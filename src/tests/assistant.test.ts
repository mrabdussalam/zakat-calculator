import { GET, POST } from '@/app/api/assistant/route'
import { validExplanation } from '@/lib/assistant'

const testKey = 'test-only-credential'
const previousKey = process.env.META_API_KEY
const previousFlag = process.env.ZAKAT_AI_ENABLED
const question = { mode: 'ask', topic: 'cash', language: 'en', question: 'Does nisab reduce my cash?' }
const submit = (body: unknown, headers = {}) => POST(new Request('http://localhost/api/assistant', {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body)
}))
beforeEach(() => {
  process.env.META_API_KEY = testKey
  process.env.ZAKAT_AI_ENABLED = 'true'
})
afterEach(() => {
  jest.restoreAllMocks()
  if (previousKey) process.env.META_API_KEY = previousKey
  else delete process.env.META_API_KEY
  if (previousFlag) process.env.ZAKAT_AI_ENABLED = previousFlag
  else delete process.env.ZAKAT_AI_ENABLED
})

test('no key or disabled flag leaves the existing FAQ available without calling the provider', async () => {
  const fetch = jest.spyOn(global, 'fetch')
  delete process.env.META_API_KEY
  expect(await GET().json()).toEqual({ enabled: false })
  expect((await submit(question)).status).toBe(503)
  process.env.META_API_KEY = testKey
  process.env.ZAKAT_AI_ENABLED = 'false'
  expect((await submit(question)).status).toBe(503)
  expect(fetch).not.toHaveBeenCalled()
})

test('only the allowed topic and general question can leave the browser', async () => {
  const fetch = jest.spyOn(global, 'fetch')
  for (const request of [
    { ...question, topic: 'constructor' }, { ...question, question: 'x'.repeat(501) },
    { ...question, question: 'My balance is $1,500' }, { ...question, question: 'sam@example.com' },
    { ...question, assets: [123] }, { mode: 'explain', language: 'en', cash: 123 }
  ]) expect((await submit(request)).status).toBe(400)
  expect((await submit(question, { origin: 'https://example.org' })).status).toBe(403)
  expect(fetch).not.toHaveBeenCalled()
})

function stream(...content: string[]) {
  return new Response(content.map(part => 'data: ' + JSON.stringify({
    choices: [{ delta: { content: part, reasoning_content: 'hidden' } }]
  }) + '\n\n').join('') + 'data: [DONE]\n\n')
}

test('streams only public text and validated reference keys from the relevant notes', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(stream('3', '\nNisab ', 'is a threshold.'))
  const result = await submit(question)
  const text = await result.text()
  expect(text.split('\n').filter(Boolean).map(line => JSON.parse(line))).toEqual([
    { sources: ['nisab'] }, { text: 'Nisab ' }, { text: 'is a threshold.' }, { done: true }
  ])
  const [url, options] = fetch.mock.calls[0]
  expect(url).toBe('https://api.meta.ai/v1/chat/completions')
  expect(JSON.parse(String(options?.body))).toMatchObject({ model: 'muse-ember-1.1', reasoning_effort: 'low', stream: true })
  expect(text).not.toContain(testKey)
  expect(text).not.toContain('hidden')
})
test('unrecognized evidence does not display an invented answer or link', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValueOnce(stream('999\nA made up claim at https://example.org'))
  const result = await (await submit(question)).text()
  expect(result).toContain('qualified scholar')
  expect(result).not.toContain('example.org')
})
test('upstream errors do not expose credentials or provider messages', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValueOnce(new Response(testKey, { status: 401 }))
  const result = await submit(question)
  expect(result.status).toBe(502)
  expect(await result.text()).not.toContain(testKey)
})
test('explanation templates must be amount-free and use the known placeholders', async () => {
  const copy = { reached: '[BASE] meets [LIMIT], [RATE] gives [DUE].', below: '[BASE] misses [LIMIT] by [GAP].', empty: 'No payment.' }
  expect(validExplanation(copy)).toBe(true)
  expect(validExplanation({ ...copy, reached: 'Pay $50' })).toBe(false)
  expect(validExplanation({ ...copy, below: '[BASE] [LIMIT] [GAP] [CARD]' })).toBe(false)
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(Response.json({
    choices: [{ message: { content: JSON.stringify(copy) } }]
  }))
  const data = { mode: 'explain', language: 'en' }
  expect(await (await submit(data)).json()).toEqual(copy)
  expect(await (await submit(data)).json()).toEqual(copy)
  expect(fetch).toHaveBeenCalledTimes(1)
})
test('rate limits repeated user submissions before they can spend more tokens', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async () => stream('0\n'))
  for (let i = 0; i < 9; i++) {
    const result = await submit(question, { 'x-real-ip': '192.0.2.20' })
    expect(result.status).toBe(i < 8 ? 200 : 429)
    await result.text()
  }
  expect(fetch).toHaveBeenCalledTimes(8)
})
