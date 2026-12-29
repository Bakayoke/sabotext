export type Lang = 'sv' | 'en'

export type Localized = { sv: string; en: string }

export type RoomStatus = 'lobby' | 'write' | 'sabotage' | 'vote' | 'reveal' | 'finished'

export type RoundMode = 'normal' | 'wouldSend' | 'doubleSabotage' | 'finale'

/** Host-picked prompt vibe for the match */
export type PromptPack = 'mix' | 'work' | 'dating' | 'family' | 'chaos' | 'newyear'

export type Player = {
  id: string
  name: string
  score: number
  connected: boolean
  playing: boolean
}

export type Prompt = {
  id: string
  recipient: Localized
  task: Localized
}

export type Submission = {
  id: string
  authorId: string
  text: string
  /** true = player's own write (shown in sabotage; not voted on) */
  isOriginal: boolean
  /** Whose original this sabotage rewrote */
  targetAuthorId?: string | null
}

export type RoundResult = {
  submissionId: string
  authorId: string
  authorName: string
  text: string
  votes: number
  gained: number
  /** Original text that was sabotaged */
  originalText?: string
  targetName?: string
}

export type MatchHighlight = {
  round: number
  promptTask: string
  originalText: string
  winnerText: string
  authorName: string
  votes: number
}

/** End-of-match brag stats for rematch fuel */
export type MatchStats = {
  topRivalry: { saboteur: string; victim: string; count: number } | null
  mostVoted: { name: string; votes: number } | null
  clutch: { name: string; gained: number; text: string } | null
}

export type PremiumTier = 'free' | 'party'

export type PremiumLimits = {
  /** 0 = unlimited */
  maxPlayers: number
  roundCounts: number[]
}

export type Room = {
  /** Per-player rejoin secrets. Server-only: never include in public room payloads. */
  sessionTokens?: Record<string, string>
  code: string
  hostId: string
  players: Player[]
  language: Lang
  roundCount: number
  hostPlays: boolean
  /** Prompt vibe for this match */
  promptPack: PromptPack
  status: RoomStatus
  /** Prompt ids used this match (avoid repeats) */
  usedPromptIds: string[]
  currentRound: number
  /** Special round flavour for UI + scoring */
  roundMode: RoundMode
  writerId: string | null
  prompt: Prompt | null
  /** When set, recipient was replaced with a player name */
  promptIsPersonal: boolean
  /** Writer order for this match */
  writerOrder: string[]
  writerIndex: number
  originalText: string
  submissions: Submission[]
  /** saboteur playerId → original author playerId */
  sabotageTargets: Record<string, string>
  /** Stable display order of sabotage submission ids during vote */
  voteOrder: string[]
  /** playerId → submissionId */
  votes: Record<string, string>
  endsAt: number
  lastRound: RoundResult[] | null
  /** Top sabotages of the match (kept top 5 by votes) */
  highlights: MatchHighlight[]
  /** saboteurId → targetId → times assigned this match */
  rivalryHits: Record<string, Record<string, number>>
  /** playerId → total votes received on their sabotages */
  votesReceived: Record<string, number>
  /** Biggest single-round point haul */
  clutchBest: { playerId: string; gained: number; text: string } | null
  premiumExpiresAt: number | null
  /** Listed on Find game / open lobbies */
  isPublic: boolean
  /** People who tried to join while room was full */
  waitlist: { id: string; name: string; at: number }[]
  updatedAt: number
}

export type PublicSubmission = {
  id: string
  text: string
  /** Only revealed after vote / in reveal */
  authorName?: string
  votes?: number
  isYours?: boolean
  isOriginal?: boolean
}

export type PublicRoom = {
  code: string
  hostId: string
  players: Player[]
  language: Lang
  roundCount: number
  hostPlays: boolean
  promptPack: PromptPack
  status: RoomStatus
  currentRound: number
  totalRounds: number
  roundMode: 'normal' | 'wouldSend' | 'doubleSabotage' | 'finale'
  writerId: string | null
  writerName: string | null
  youAreWriter: boolean
  youAreSpectator: boolean
  /** True when you have no sabotage assignment (e.g. double-sabotage victim) */
  youSkipSabotage: boolean
  prompt: { recipient: string; task: string } | null
  /** True when recipient is a player in the room */
  promptIsPersonal: boolean
  originalText: string | null
  /** Whose SMS you are sabotaging */
  sabotageTargetName: string | null
  /** Names of players still finishing this phase */
  waitingNames: string[]
  /** Who is rewriting your SMS right now (sabotage phase) */
  saboteursOnYou: string[]
  /** Your own write this round */
  yourWrite: string | null
  /** Your submitted sabotage text if any */
  yourSabotage: string | null
  writeCount: number
  writeNeeded: number
  sabotageCount: number
  sabotageNeeded: number
  submissions: PublicSubmission[]
  yourVote: string | null
  votedCount: number
  voterCount: number
  endsAt: number
  lastRound: RoundResult[] | null
  phaseSeconds: number
  premiumTier: PremiumTier
  premiumExpiresAt: number | null
  limits: PremiumLimits
  isPublic: boolean
  waitlist: { id: string; name: string; at: number }[]
  highlights: MatchHighlight[]
  matchStats: MatchStats | null
}
