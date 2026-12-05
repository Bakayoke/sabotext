import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import cors from 'cors'
import {
  allRooms,
  createRoom,
  disconnectSocket,
  getBinding,
  getRoom,
  hydrateRooms,
  joinRoom,
  leaveRoom,
  liveActivity,
  listPublicLobbies,
  onPhaseTimeout,
  pruneIdleRooms,
  reconnectSocket,
  rematch,
  roomsNeedingTick,
  setBroadcastHook,
  setHostPlaying,
  setLanguage,
  setPersistHook,
  setPublicLobby,
  setRoundCount,
  setPromptPack,
  startGame,
  submitOriginal,
  submitSabotage,
  castVote,
  toPublicRoom,
  getAllowedRounds,
} from './rooms.js'
import { allPasses, restorePasses, setPassPersistHook } from './premium.js'
import { buildSnapshot, flushPersist, initPersist, loadSnapshot, persistDiagnostics, scheduleSave } from './persist.js'
import { funnelSnapshot, publicActivity, trackFunnel, type FunnelEvent } from './metrics.js'
import { exampleHighlights, localize, todaysTheme } from './prompts.js'
import {
  adminTokenOk,
  getStatsSnapshot,
  initStats,
  renderStatsHtml,
} from './stats.js'
import { sessionTokenFor } from './sessionTokens.js'
import { createBootRecovery } from './bootRecovery.js'
import { getRoom as getRoomForRecovery, hydrateRooms as hydrateForRecovery } from './rooms.js'
import { hardenSocket, installProcessGuards } from './socketGuard.js'

installProcessGuards()

const recoverFromSnapshot = createBootRecovery({
  load: loadSnapshot,
  getRoom: getRoomForRecovery,
  hydrate: hydrateForRecovery,
})

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 3001

const defaultOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://sabotext.linus-stenvi.workers.dev',
  'https://sabotext.com',
  'https://www.sabotext.com',
]

const corsOrigins = (process.env.CORS_ORIGIN ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const allowedOrigins = [...new Set([...defaultOrigins, ...corsOrigins])]

const app = express()
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
)

app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    name: 'sabotext',
    free: true,
    persist: persistDiagnostics(),
    rounds: getAllowedRounds(),
  })
})

app.get('/api/lobbies', (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : req.query.lang === 'sv' ? 'sv' : null
  const lobbies = listPublicLobbies({ language: lang, limit: 24 })
  const live = liveActivity()
  res.json({
    lobbies,
    onlineRooms: lobbies.length,
    weekThemePack: null,
    activity: publicActivity(live),
  })
})

app.get('/api/home', (req, res) => {
  const lang = req.query.lang === 'en' ? 'en' : 'sv'
  const theme = todaysTheme()
  const live = liveActivity()
  res.json({
    theme: {
      id: theme.id,
      label: localize(theme.label, lang),
      blurb: localize(theme.blurb, lang),
    },
    examples: exampleHighlights(lang),
    activity: publicActivity(live),
  })
})

app.post('/api/metrics', (req, res) => {
  const event = String(req.body?.event ?? '') as FunnelEvent
  const meta = typeof req.body?.meta === 'string' ? req.body.meta : undefined
  trackFunnel(event, meta)
  res.json({ ok: true })
})

app.get('/api/metrics', (_req, res) => {
  res.json(funnelSnapshot())
})

app.get('/api/admin/stats', async (req, res) => {
  const token =
    (typeof req.query.token === 'string' && req.query.token) ||
    (typeof req.headers['x-admin-token'] === 'string' && req.headers['x-admin-token']) ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null)
  if (!adminTokenOk(token)) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }
  if (!process.env.ADMIN_STATS_TOKEN?.trim()) {
    res.status(503).json({ error: 'ADMIN_STATS_TOKEN not configured' })
    return
  }
  const snap = await getStatsSnapshot()
  const wantsHtml =
    req.query.format === 'html' ||
    (typeof req.headers.accept === 'string' && req.headers.accept.includes('text/html'))
  if (wantsHtml) {
    res.type('html').send(renderStatsHtml(snap))
    return
  }
  res.json(snap)
})

app.get('/api/room/:code/preview', (req, res) => {
  const room = getRoom(String(req.params.code ?? '').toUpperCase())
  if (!room) {
    res.status(404).json({ error: 'not found' })
    return
  }
  res.json({
    code: room.code,
    status: room.status,
    language: room.language,
    playerCount: room.players.length,
    roundCount: room.roundCount,
  })
})

const clientDist = path.join(__dirname, '../client/dist')
app.use(express.static(clientDist))
app.get('/{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next()
  res.sendFile(path.join(clientDist, 'index.html'), (err) => {
    if (err) next()
  })
})

const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 20_000,
  pingTimeout: 60_000,
  connectTimeout: 30_000,
})

function broadcastRoom(roomCode: string) {
  const room = getRoom(roomCode)
  if (!room) return
  const sockets = io.sockets.adapter.rooms.get(roomCode)
  if (!sockets) return
  for (const socketId of sockets) {
    const binding = getBinding(socketId)
    const socket = io.sockets.sockets.get(socketId)
    if (socket && binding) {
      socket.emit('room', toPublicRoom(room, binding.playerId))
    }
  }
}

io.on('connection', (socket) => {
  hardenSocket(socket)

  socket.on('create', ({ name, roundCount, hostPlays, language, promptPack }, ack) => {
    try {
      const { room, playerId } = createRoom(
        name,
        Number(roundCount) || 6,
        socket.id,
        hostPlays !== false,
        language === 'en' ? 'en' : 'sv',
        null,
        promptPack,
      )
      socket.join(room.code)
      const payload = { playerId, room: toPublicRoom(room, playerId) }
      ack?.({ ...payload, sessionToken: sessionTokenFor(room, playerId) })
      socket.emit('room', payload.room)
    } catch {
      ack?.({ error: 'Kunde inte skapa spel' })
    }
  })

  socket.on('setPublicLobby', ({ isPublic }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = setPublicLobby(binding.code, binding.playerId, Boolean(isPublic))
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('join', async ({ code, name }, ack) => {
    try {
      let result = joinRoom(String(code ?? ''), String(name ?? ''), socket.id)
      if ('error' in result && (await recoverFromSnapshot(String(code ?? '')))) {
        result = joinRoom(String(code ?? ''), String(name ?? ''), socket.id)
      }
      if ('error' in result) {
        if (result.code === 'ROOM_FULL' && result.roomCode) {
          broadcastRoom(result.roomCode)
        }
        ack?.({
          error: result.error,
          code: result.code,
          roomCode: result.roomCode,
          waitlistCount: result.waitlistCount,
        })
        return
      }
      socket.join(result.room.code)
      const payload = { playerId: result.playerId, room: toPublicRoom(result.room, result.playerId) }
      ack?.({ ...payload, sessionToken: sessionTokenFor(result.room, result.playerId) })
      socket.emit('room', payload.room)
      broadcastRoom(result.room.code)
    } catch {
      ack?.({ error: 'Kunde inte gå med' })
    }
  })

  socket.on('rejoin', async ({ code, playerId, sessionToken }, ack) => {
    try {
      let result = reconnectSocket(String(code ?? ''), String(playerId ?? ''), socket.id, sessionToken)
      if ('error' in result && (await recoverFromSnapshot(String(code ?? ''), String(playerId ?? '')))) {
        result = reconnectSocket(String(code ?? ''), String(playerId ?? ''), socket.id, sessionToken)
      }
      if ('error' in result) {
        ack?.(result)
        return
      }
      socket.join(result.code)
      const payload = { playerId, room: toPublicRoom(result, playerId) }
      ack?.({ ...payload, sessionToken: sessionTokenFor(result, String(playerId)) })
      socket.emit('room', payload.room)
      broadcastRoom(result.code)
    } catch {
      ack?.({ error: 'Kunde inte återansluta' })
    }
  })

  socket.on('leave', (_data, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) {
      ack?.({ ok: true })
      return
    }
    const code = binding.code
    const result = leaveRoom(code, binding.playerId, socket.id)
    if ('error' in result) return ack?.({ error: result.error })
    void socket.leave(code)
    ack?.({ ok: true })
    if (!result.empty) broadcastRoom(code)
  })

  socket.on('setRoundCount', ({ count }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = setRoundCount(binding.code, binding.playerId, Number(count))
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('setPromptPack', ({ pack }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = setPromptPack(binding.code, binding.playerId, pack)
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('setHostPlaying', ({ playing }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = setHostPlaying(binding.code, binding.playerId, Boolean(playing))
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('setLanguage', ({ language }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = setLanguage(binding.code, binding.playerId, language === 'en' ? 'en' : 'sv')
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('start', (_data, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = startGame(binding.code, binding.playerId)
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('submitOriginal', ({ text }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = submitOriginal(binding.code, binding.playerId, String(text ?? ''))
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('submitSabotage', ({ text }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = submitSabotage(binding.code, binding.playerId, String(text ?? ''))
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('castVote', ({ submissionId }, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = castVote(binding.code, binding.playerId, String(submissionId ?? ''))
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('rematch', (_data, ack) => {
    const binding = getBinding(socket.id)
    if (!binding) return ack?.({ error: 'Inte ansluten' })
    const result = rematch(binding.code, binding.playerId)
    if ('error' in result) return ack?.({ error: result.error })
    ack?.({ ok: true })
    broadcastRoom(result.code)
  })

  socket.on('disconnect', () => {
    disconnectSocket(socket.id)
  })
})

setInterval(() => {
  for (const room of roomsNeedingTick()) {
    onPhaseTimeout(room)
    broadcastRoom(room.code)
  }
}, 250)

setInterval(() => {
  pruneIdleRooms()
  scheduleSave(buildSnapshot(allPasses().values(), allRooms().values()))
}, 30_000)

async function boot() {
  const persist = await initPersist()
  const stats = await initStats()
  const persistNow = () => scheduleSave(buildSnapshot(allPasses().values(), allRooms().values()))
  setPersistHook(persistNow)
  setPassPersistHook(persistNow)
  setBroadcastHook((code) => broadcastRoom(code))

  const snapshot = await loadSnapshot()
  if (snapshot) {
    restorePasses(snapshot.passes)
    hydrateRooms(snapshot.rooms)
    console.log(
      `Persist restore: ${snapshot.passes.length} passes, ${snapshot.rooms.length} rooms (${persist.backend})`,
    )
  } else if (persist.backend) {
    console.log(`Persist ready (${persist.backend}) — empty state`)
  } else {
    console.log(
      'Persist: memory only. Set REDIS_URL or SABOTEXT_DATA_DIR to keep Party/rooms across restarts.',
    )
  }

  process.on('SIGTERM', () => {
    void flushPersist().finally(() => process.exit(0))
  })
  process.on('SIGINT', () => {
    void flushPersist().finally(() => process.exit(0))
  })

  httpServer.listen(PORT, () => {
    const pdiag = persistDiagnostics()
    console.log(`Sabotext API on :${PORT}`)
    console.log(`Allowed origins: ${allowedOrigins.join(', ')}`)
    console.log('Billing: free (no Stripe)')
    console.log(
      `Persist: ${pdiag.configured ? pdiag.backend : 'memory only'}${pdiag.hint ? ` | ${pdiag.hint}` : ''}`,
    )
    console.log(`Stats: ${stats.name}${stats.configured ? '' : ' (ephemeral)'}`)
  })
}

void boot()
