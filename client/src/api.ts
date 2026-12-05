import { installWakeReconnect } from './wakeReconnect'
import { captureSessionToken, withSessionToken } from './sessionToken'
import { io, Socket } from 'socket.io-client'
import type { Lang, PromptPack, PublicRoom } from './types'

const SESSION_KEY = 'sabotext-session'
export const NAME_KEY = 'sabotext-name'
export const GANG_KEY = 'sabotext-gang'

const GANG_TTL_MS = 36 * 60 * 60 * 1000

export type GangSave = { code: string; at: number }

export type HomePayload = {
  theme: { id: string; label: string; blurb: string }
  examples: { task: string; original: string; sabotage: string }[]
  activity: {
    gamesTonight: number
    liveRooms: number
    livePlayers: number
    openLobbies: number
  }
}

export type PublicLobbyCard = {
  code: string
  language: Lang
  playerCount: number
  maxPlayers: number
  seatsLeft: number | null
  roundCount: number
  party: boolean
}

export type LobbiesPayload = {
  lobbies: PublicLobbyCard[]
  onlineRooms: number
  activity?: HomePayload['activity']
}

export type Session = { code: string; playerId: string; name: string }

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function saveSession(session: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}

export function loadPreferredName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || ''
  } catch {
    return ''
  }
}

export function savePreferredName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim().slice(0, 20))
  } catch {
    // ignore
  }
}

export function loadGang(): GangSave | null {
  try {
    const raw = localStorage.getItem(GANG_KEY)
    if (!raw) return null
    const gang = JSON.parse(raw) as GangSave
    if (!gang?.code || !gang?.at || Date.now() - gang.at > GANG_TTL_MS) {
      localStorage.removeItem(GANG_KEY)
      return null
    }
    return gang
  } catch {
    return null
  }
}

export function saveGang(code: string) {
  try {
    localStorage.setItem(
      GANG_KEY,
      JSON.stringify({ code: code.toUpperCase().slice(0, 4), at: Date.now() } satisfies GangSave),
    )
  } catch {
    // ignore
  }
}

export function clearGang() {
  try {
    localStorage.removeItem(GANG_KEY)
  } catch {
    // ignore
  }
}

let socket: Socket | null = null
let rejoinInFlight: Promise<Ack<{ playerId: string; room: PublicRoom }> | null> | null = null
let connectionListenersAttached = false

/** Controls whether connect/resume may auto-rejoin a saved session. */
type RejoinPolicy = { mode: 'auto' } | { mode: 'off' } | { mode: 'only'; code: string }
let rejoinPolicy: RejoinPolicy = { mode: 'auto' }

export function setRejoinPolicy(policy: RejoinPolicy) {
  rejoinPolicy = policy
}

function isGoneError(error?: string) {
  if (!error) return false
  const e = error.toLowerCase()
  return (
    e.includes('finns inte') ||
    e.includes('hittades inte') ||
    e.includes('not found') ||
    e.includes('saknas') ||
    e.includes('no player')
  )
}

type ConnectionHandlers = {
  onRoom?: (room: PublicRoom) => void
  onConnection?: (connected: boolean) => void
}

const handlers: ConnectionHandlers = {}

function socketUrl() {
  const url = import.meta.env.VITE_SOCKET_URL as string | undefined
  return url && url.length > 0 ? url : undefined
}

function apiBase() {
  const url = import.meta.env.VITE_SOCKET_URL as string | undefined
  if (url && url.length > 0) return url.replace(/\/$/, '')
  if (typeof window !== 'undefined') return window.location.origin
  return ''
}

export function getSocket() {
  if (!socket) {
    socket = io(socketUrl(), {
      autoConnect: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
      timeout: 20_000,
    })
    installWakeReconnect(socket, () => ensureSessionBound())
  }

  if (!connectionListenersAttached) {
    connectionListenersAttached = true
    socket.on('connect', () => {
      handlers.onConnection?.(true)
      void ensureSessionBound()
    })
    socket.on('disconnect', (reason) => {
      handlers.onConnection?.(false)
      // Transport close often recovers via socket.io; keep session
      if (reason === 'io server disconnect') {
        socket?.connect()
      }
    })
    socket.on('room', (room: PublicRoom) => {
      handlers.onRoom?.(room)
    })
  }

  return socket
}

export function bindSocketHandlers(next: ConnectionHandlers) {
  handlers.onRoom = next.onRoom
  handlers.onConnection = next.onConnection
  getSocket()
}

export async function ensureSessionBound(retries = 5): Promise<Ack<{ playerId: string; room: PublicRoom }> | null> {
  const session = loadSession()
  if (!session) return null
  if (rejoinPolicy.mode === 'off') return null
  if (rejoinPolicy.mode === 'only' && session.code !== rejoinPolicy.code) return null
  if (rejoinInFlight) return rejoinInFlight

  rejoinInFlight = (async () => {
    let last: Ack<{ playerId: string; room: PublicRoom }> = {
      error: 'rejoin failed',
    } as Ack<{ playerId: string; room: PublicRoom }>
    for (let i = 0; i < retries; i++) {
      last = await rejoinGame(session.code, session.playerId)
      if (!last.error && last.room && last.playerId) {
        saveSession({
          code: last.room.code,
          playerId: last.playerId,
          name: session.name,
        })
        return last
      }
      if (isGoneError(last.error)) {
        clearSession()
        break
      }
      await new Promise((r) => setTimeout(r, 500 * (i + 1)))
    }
    return last.error ? last : null
  })()

  try {
    return await rejoinInFlight
  } finally {
    rejoinInFlight = null
  }
}

/** Call when app becomes visible again (phone unlock / tab focus). */
export function resumeSession() {
  const s = getSocket()
  if (!s.connected) s.connect()
  return ensureSessionBound()
}

function whenConnected(): Promise<Socket> {
  const s = getSocket()
  if (s.connected) return Promise.resolve(s)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('Kunde inte ansluta till servern. Kolla nätverket och försök igen.'))
    }, 20_000)

    // Don't give up on a single failed attempt: socket.io keeps retrying,
    // and a brief network blip should feel like a pause, not an error.
    const onConnect = () => {
      cleanup()
      resolve(s)
    }
    const cleanup = () => {
      clearTimeout(timer)
      s.off('connect', onConnect)
    }

    s.on('connect', onConnect)
    if (!s.active) s.connect()
  })
}

type Ack<T> = T & { error?: string }

async function emitAck<T>(event: string, data: unknown): Promise<Ack<T>> {
  try {
    const s = await whenConnected()
    if (event !== 'create' && event !== 'join' && event !== 'rejoin' && event !== 'leave') {
      await ensureSessionBound(2)
    }
    return await new Promise<Ack<T>>((resolve) => {
      s.timeout(12_000).emit(event, withSessionToken(data), (err: Error | null, res: Ack<T>) => {
        if (!err) captureSessionToken(res, data)
        if (err) resolve({ error: 'Inget svar från servern' } as Ack<T>)
        else resolve(res ?? ({ error: 'Tomt svar' } as Ack<T>))
      })
    })
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Anslutningsfel' } as Ack<T>
  }
}

export function createGame(
  name: string,
  roundCount: number,
  hostPlays: boolean,
  language: Lang,
  promptPack: PromptPack = 'mix',
) {
  return emitAck<{ playerId: string; room: PublicRoom }>('create', {
    name,
    roundCount,
    hostPlays,
    language,
    promptPack,
  })
}

export function joinGame(code: string, name: string) {
  return emitAck<{
    playerId: string
    room: PublicRoom
    code?: string
    roomCode?: string
    waitlistCount?: number
  }>('join', { code, name })
}

export function rejoinGame(code: string, playerId: string) {
  return emitAck<{ playerId: string; room: PublicRoom }>('rejoin', { code, playerId })
}

export async function leaveGame() {
  setRejoinPolicy({ mode: 'off' })
  try {
    await emitAck<{ ok?: boolean }>('leave', {})
  } catch {
    // ignore
  }
  clearSession()
  setRejoinPolicy({ mode: 'auto' })
}

export function setRoundCount(count: number) {
  return emitAck<{ ok?: boolean }>('setRoundCount', { count })
}

export function setPromptPack(pack: PromptPack) {
  return emitAck<{ ok?: boolean }>('setPromptPack', { pack })
}

export function setHostPlaying(playing: boolean) {
  return emitAck<{ ok?: boolean }>('setHostPlaying', { playing })
}

export function setLanguage(language: Lang) {
  return emitAck<{ ok?: boolean }>('setLanguage', { language })
}

export function setPublicLobby(isPublic: boolean) {
  return emitAck<{ ok?: boolean }>('setPublicLobby', { isPublic })
}

export function startGame() {
  return emitAck<{ ok?: boolean }>('start', {})
}

export function rematchGame() {
  return emitAck<{ ok?: boolean }>('rematch', {})
}

export function submitOriginal(text: string) {
  return emitAck<{ ok?: boolean }>('submitOriginal', { text })
}

export function submitSabotage(text: string) {
  return emitAck<{ ok?: boolean }>('submitSabotage', { text })
}

export function castVote(submissionId: string) {
  return emitAck<{ ok?: boolean }>('castVote', { submissionId })
}

export async function fetchHome(lang: Lang): Promise<HomePayload> {
  const fallback: HomePayload = {
    theme: { id: 'default', label: 'Sabotext', blurb: '' },
    examples: [],
    activity: { gamesTonight: 0, liveRooms: 0, livePlayers: 0, openLobbies: 0 },
  }
  try {
    const res = await fetch(`${apiBase()}/api/home?lang=${lang}`)
    if (!res.ok) return fallback
    return (await res.json()) as HomePayload
  } catch {
    return fallback
  }
}

export async function fetchLobbies(lang: Lang): Promise<LobbiesPayload> {
  const empty: LobbiesPayload = { lobbies: [], onlineRooms: 0 }
  try {
    const res = await fetch(`${apiBase()}/api/lobbies?lang=${lang}`)
    if (!res.ok) return empty
    return (await res.json()) as LobbiesPayload
  } catch {
    return empty
  }
}

export async function trackMetric(
  event: 'room_full' | 'waitlist_join' | 'game_start' | 'game_finished' | 'share_results' | 'lobby_almost_full',
  meta?: string,
) {
  try {
    await fetch(`${apiBase()}/api/metrics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, meta }),
    })
  } catch {
    // ignore
  }
}
