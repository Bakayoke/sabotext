import { beforeEach, afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allRooms,
  castVote,
  createRoom,
  disconnectSocket,
  getRoom,
  hydrateRooms,
  joinRoom,
  leaveRoom,
  onPhaseTimeout,
  reconnectSocket,
  roomsNeedingTick,
  startGame,
  submitOriginal,
  submitSabotage,
  toPublicRoom,
} from './rooms.js'
import { sessionTokenFor } from './sessionTokens.js'
import { funnelSnapshot } from './metrics.js'
import type { Room } from './types.js'

const GRACE = 91_000

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() }))
afterEach(() => {
  mock.timers.reset()
  allRooms().clear()
})

function startMatch(count: number) {
  const { room, playerId } = createRoom('P0', 8, 's0')
  const ids = [playerId]
  for (let i = 1; i < count; i++) {
    const res = joinRoom(room.code, `P${i}`, `s${i}`)
    assert.ok('playerId' in res)
    ids.push(res.playerId)
  }
  assert.ok(!('error' in startGame(room.code, playerId)))
  return { room, ids }
}

function rejoin(room: Room, id: string, socket: string) {
  const res = reconnectSocket(room.code, id, socket, sessionTokenFor(room, id))
  assert.ok(!('error' in res))
}

const write = (room: Room, id: string) => submitOriginal(room.code, id, 'original')
const sabotage = (room: Room, id: string) => submitSabotage(room.code, id, 'sabotage')

function restart(room: Room): Room {
  const saved = JSON.parse(JSON.stringify(room)) as Room
  saved.players.forEach((p) => (p.connected = false))
  room.players.forEach((_, i) => disconnectSocket(`s${i}`))
  allRooms().delete(room.code)
  hydrateRooms([saved])
  return getRoom(room.code)!
}

test('a player who returns after texts were dealt does not block sabotage', () => {
  const { room, ids } = startMatch(3)
  write(room, ids[0]!)
  write(room, ids[1]!)
  disconnectSocket('s2')
  mock.timers.tick(GRACE)
  assert.equal(room.status, 'sabotage')
  rejoin(room, ids[2]!, 's2b')
  assert.equal(toPublicRoom(room, ids[2]!).youSkipSabotage, true)
  assert.deepEqual(toPublicRoom(room, ids[0]!).waitingNames.sort(), ['P0', 'P1'])
  sabotage(room, ids[0]!)
  sabotage(room, ids[1]!)
  assert.equal(room.status, 'vote')
})

test('match ends when the other player leaves a two-player game while writing', () => {
  for (const submitFirst of [true, false]) {
    const { room, ids } = startMatch(2)
    if (submitFirst) write(room, ids[0]!)
    leaveRoom(room.code, ids[1]!, 's1')
    assert.equal(room.status, 'finished')
  }
})

test('match ends when the other player disappears for good, not on a short blip', () => {
  const { room, ids } = startMatch(2)
  write(room, ids[0]!)
  disconnectSocket('s1')
  mock.timers.tick(30_000)
  assert.equal(room.status, 'write')
  mock.timers.tick(GRACE)
  assert.equal(room.status, 'finished')
})

test('both players away: the first one back waits for the other', () => {
  const { room, ids } = startMatch(2)
  write(room, ids[1]!)
  disconnectSocket('s0')
  disconnectSocket('s1')
  mock.timers.tick(GRACE)
  assert.equal(room.status, 'write')
  rejoin(room, ids[0]!, 's0b')
  assert.equal(room.status, 'write')
  write(room, ids[0]!)
  assert.equal(room.status, 'write')
  rejoin(room, ids[1]!, 's1b')
  assert.equal(room.status, 'sabotage')
})

test('restart during reveal continues with the next round', () => {
  const { room, ids } = startMatch(3)
  ids.forEach((id) => write(room, id))
  ids.forEach((id) => sabotage(room, id))
  const pick = room.submissions.find((s) => !s.isOriginal)!.id
  ids.forEach((id) => castVote(room.code, id, pick))
  assert.equal(room.status, 'reveal')
  mock.timers.tick(20_000)
  const after = restart(room)
  roomsNeedingTick().forEach(onPhaseTimeout)
  assert.equal(after.status, 'write')
  assert.equal(after.currentRound, 2)
})

test('restart while writing waits for everyone to come back', () => {
  const { room, ids } = startMatch(3)
  const after = restart(room)
  rejoin(after, ids[0]!, 'r0')
  write(after, ids[0]!)
  assert.equal(after.status, 'write')
  rejoin(after, ids[1]!, 'r1')
  write(after, ids[1]!)
  assert.equal(after.status, 'write')
  mock.timers.tick(GRACE)
  assert.equal(after.status, 'sabotage')
})

test('public metrics never contain room codes', () => {
  const { room } = startMatch(2)
  assert.ok(!JSON.stringify(funnelSnapshot()).includes(room.code))
})
