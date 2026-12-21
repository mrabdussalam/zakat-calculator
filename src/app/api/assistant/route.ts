import { helpTopics, type HelpTopic } from '@/config/faqs'
import { hasPrivateDetails, QUESTION_LIMIT, type AssistantRequest } from '@/lib/assistant'
import { askQuestion, getExplanation } from '@/lib/muse'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
const enabled = () => Boolean(process.env.META_API_KEY?.trim()) && process.env.ZAKAT_AI_ENABLED !== 'false'
const failure = (status: number) => Response.json({ error: 'Assistant unavailable' }, { status, headers })

// Per-instance guardrails. Production deployments with multiple workers should also
// enforce a shared quota at their hosting provider.
const windows = new Map<string, { until: number; count: number }>()
let month = ''
let requests = 0
function allowed(req: Request) {
  const now = Date.now()
  const period = new Date(now).toISOString().slice(0, 7)
  if (period !== month) { month = period; requests = 0 }
  if (requests >= 5000) return false
  const ip = req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  if (windows.size > 1000) {
    for (const [key, entry] of windows) if (entry.until < now) windows.delete(key)
    if (windows.size > 1000 && !windows.has(ip)) return false
  }
  const old = windows.get(ip)
  const entry = old && old.until > now ? old : { until: now + 60000, count: 0 }
  windows.set(ip, entry)
  if (entry.count >= 8) return false
  entry.count++
  requests++
  return true
}

export function GET() {
  return Response.json({ enabled: enabled() }, { headers })
}

async function readRequest(req: Request): Promise<AssistantRequest | null> {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return null
  const reader = req.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder()
  let size = 0
  let raw = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > 4096) { await reader.cancel(); return null }
    raw += decoder.decode(value, { stream: true })
  }
  const input = JSON.parse(raw + decoder.decode())
  const { mode, language, topic, question } = input
  if (language !== 'en' && language !== 'ru') return null
  if (mode === 'explain' && Object.keys(input).length === 2) return { mode, language }
  if (mode !== 'ask' || Object.keys(input).length !== 4 || typeof topic !== 'string' ||
    !Object.hasOwn(helpTopics, topic) || typeof question !== 'string' || !question.trim() ||
    question.length > QUESTION_LIMIT || hasPrivateDetails(question)) return null
  return { mode, language, topic: topic as HelpTopic, question: question.trim() }
}

export async function POST(req: Request) {
  if (!enabled()) return failure(503)
  const origin = req.headers.get('origin')
  if (req.headers.get('sec-fetch-site') === 'cross-site') return failure(403)
  try {
    if (origin && new URL(origin).host !== (req.headers.get('host') || new URL(req.url).host)) return failure(403)
  } catch { return failure(403) }
  const input = await readRequest(req).catch(() => null)
  if (!input) return failure(400)
  if (!allowed(req)) return failure(429)
  try {
    if (input.mode === 'explain') return Response.json(await getExplanation(input.language, req.signal), { headers })
    return new Response(await askQuestion(input, req.signal), {
      headers: { ...headers, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' }
    })
  } catch {
    return failure(502)
  }
}
