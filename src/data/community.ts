import { z } from 'zod'

const label = z.string().trim().min(1)
const count = z.number().int().nonnegative()
const date = z.iso.datetime({ offset: true })
const score = z.tuple([count, count])
const local = z.object({en:label,id:label})
const pairing = z.object({ home: label, away: label, id:label.optional(), homeId:label.optional(), awayId:label.optional(),
  modeId:label.optional(), division:count.optional(), goals:z.array(z.object({minute:count,player:label,assist:label.optional()})).optional() })

const fixture = pairing.extend({
  startsAt: date.optional(),
  score: score.optional(),
  penalties: score.optional()
})

const matchmakingWindow = z.object({ startsAt: date, endsAt: date })
  .refine(window => Date.parse(window.startsAt) < Date.parse(window.endsAt))

const schemas = {
  status:z.object({
    state:z.enum(['online','maintenance','offline']),
    checkedAt:date,
    onlinePlayers:count.optional(),
    divisionsPlayers:count.optional()
  }),
  modes:z.object({id:label}),
  news:z.object({id:label,category:z.enum(['event','maintenance','data','announcement']),at:date,expires:date.optional(),priority:count.default(0),
    title:local,summary:local,body:local,event:label.optional(),pack:label.optional()}),
  downloads:z.object({id:z.enum(['windows','base','update']),version:label,at:date,notes:local,steps:local,restore:local,
    href:z.url({protocol:/^https?$/}).optional(),source:label,credit:label,requires:label,admin:z.boolean().optional(),server:label.optional()}),
  clans:z.object({id:label,name:label,members:z.array(label),room:label.optional()}),
  leaderboards: z.object({
    metric: z.enum(['active','goals','defence','teams','scorers','assists']),
    name: label,
    detail: label.optional(),
    value: z.number().nonnegative()
  }),
  results: pairing.extend({
    playedAt: date,
    homeTeam: label.optional(),
    awayTeam: label.optional(),
    mode: label,
    score,
    penalties: score.optional(),
    status: z.enum(['final', 'interrupted'])
  }),
  live: pairing.extend({
    mode: label,
    score: score.optional(),
    minute: count.optional()
  }),
  lobbies: z.object({
    id:label.optional(),modeId:label.optional(),server:label.optional(),lobby:label.optional(),block:label.optional(),
    sides:z.array(z.object({name:label,positions:z.array(z.object({position:label,user:label.optional()}))})).optional(),
    name: label,
    mode: label,
    players: count,
    capacity: z.number().int().positive(),
    locked: z.boolean().optional()
  }).refine(room => room.players <= room.capacity),
  rankings: z.object({
    id:label.optional(),modeId:label.optional(),wins:count.optional(),draws:count.optional(),losses:count.optional(),
    rank: z.number().int().positive(),
    player: label,
    division: z.number().int().min(1).max(12),
    points: count,
    rating: count
  }),
  competitions: z.object({
    id:label.optional(),phase:local.optional(),format:local.optional(),rules:local.optional(),entryFrom:date.optional(),entryUntil:date.optional(),
    nextMatch:date.optional(),participants:z.array(label).optional(),
    standings:z.array(z.object({
      player:label, id:label.optional(), points:count, rating:count.optional(),
      played:count.optional(), wins:count.optional(), draws:count.optional(), losses:count.optional()
    })).optional(),
    name: label,
    startsAt: date,
    endsAt: date.optional(),
    matchDeadline: date.optional(),
    matchmaking: z.array(matchmakingWindow).optional(),
    standingsUpdatedAt: date.optional(),
    participantsOnline: count.optional(),
    results: z.array(fixture.required({score:true})).optional(),
    winner: label.optional(),
    reporting: local.optional(),
    status: z.enum(['upcoming', 'open', 'in_progress', 'completed']),
    qualifiers: z.array(fixture).optional(),
    playoffs: z.array(z.object({ round: label, title: local.optional(), matches: z.array(fixture) })).optional()
  })
}

export type Collection = keyof typeof schemas
type Collections = { [K in Collection]: z.infer<(typeof schemas)[K]>[] }
export type CommunityRow<K extends Collection> = Collections[K][number]
type Feed<K extends Collection> =
  | { kind: 'ready'; rows: Collections[K] }
  | { kind: 'unconfigured' | 'error' }

const apiBase: string = import.meta.env.PUBLIC_REVIVED_API_URL?.trim().replace(/\/+$/, '') ?? ''
const demo = import.meta.env.DEV ? new URLSearchParams(location.search).get('demo') : null
export const isDemo = demo === 'filled' || demo === 'empty' || demo === 'error'
export const hasSource = Boolean(apiBase || isDemo)

const editorNews = import.meta.env.PUBLIC_EDITOR_NEWS === 'true' || (import.meta.env.DEV && !apiBase)
const pending = new Map<Collection, Promise<unknown>>()

async function request(collection: Collection): Promise<unknown> {
  if (demo === 'empty') return { items: [] }
  if (demo === 'error') throw new Error('Preview request failed')
  if (import.meta.env.DEV && demo === 'filled') {
    const { default: examples } = await import('./community.examples.json')
    return examples[collection]
  }
  const response = await fetch(collection==='news' && editorNews ? '/api/editor/public/news' : apiBase + '/' + collection, {
    credentials: 'omit',
    signal: AbortSignal.timeout(8_000)
  })
  if (!response.ok) throw new Error('Community API request failed')
  return response.json()
}

export async function readFeed<K extends Collection>(collection: K): Promise<Feed<K>> {
  if (!hasSource && !(collection==='news' && editorNews)) return { kind: 'unconfigured' }
  try {
    let payload = pending.get(collection)
    if (!payload) {
      payload = request(collection).finally(() => pending.delete(collection))
      pending.set(collection, payload)
    }
    const { items } = z.object({ items: z.array(schemas[collection]) }).parse(await payload)
    return { kind: 'ready', rows: items.filter(item => {
      const mode = 'modeId' in item ? item.modeId : undefined
      const name = 'mode' in item ? item.mode : undefined
      return ![mode,name].some(value => typeof value === 'string' && value.toLowerCase() === 'myclub')
    }) as Collections[K] }
  } catch {
    return { kind: 'error' }
  }
}
