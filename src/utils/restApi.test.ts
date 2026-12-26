import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import restApi, {
  addResponseHook,
  ApiError,
  baseURL,
  NetworkError,
  parseRestError,
  setDefaultHeader
} from './restApi'

const mockFetch = vi.fn<typeof fetch>()

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

/** What the last request was sent with */
function sent() {
  const [url, init] = mockFetch.mock.lastCall!
  return { url: url as URL, ...init, headers: init!.headers as Headers }
}

function clearCookie() {
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT'
}

beforeEach(() => {
  mockFetch.mockReset()
  mockFetch.mockImplementation(async () => json({}))
  vi.stubGlobal('fetch', mockFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
  clearCookie()
})

describe('url', () => {
  test('is relative to the API', async () => {
    await restApi.get('rooms/1/')
    expect(sent().url.href).toBe(`${baseURL}rooms/1/`)
    expect(sent()).toMatchObject({ method: 'GET', credentials: 'include' })
  })

  test('gets the params that have a value', async () => {
    await restApi.get('rooms/', {
      params: {
        meeting: 0,
        open: false,
        q: 'a&b',
        state: ['x', 'y'],
        missing: undefined,
        empty: null
      }
    })
    expect([...sent().url.searchParams]).toEqual([
      ['meeting', '0'],
      ['open', 'false'],
      ['q', 'a&b'],
      ['state', 'x'],
      ['state', 'y']
    ])
  })
})

describe('body', () => {
  test.each(['post', 'put', 'patch'] as const)(
    '%s sends objects as JSON',
    async (method) => {
      await restApi[method]('rooms/', { title: 'Hall' })
      expect(sent().method).toBe(method.toUpperCase())
      expect(sent().body).toBe('{"title":"Hall"}')
      expect(sent().headers.get('Content-Type')).toBe('application/json')
    }
  )

  test('FormData is left to the browser, content type included', async () => {
    const form = new FormData()
    await restApi.post('image/', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
    expect(sent().body).toBe(form)
    expect(sent().headers.has('Content-Type')).toBe(false)
  })

  test('is never sent with get', async () => {
    await restApi.request({ url: 'rooms/', body: { title: 'Hall' } })
    expect(sent().body).toBeUndefined()
    expect(sent().headers.has('Content-Type')).toBe(false)
  })
})

describe('headers', () => {
  beforeEach(() => setDefaultHeader('X-Test', 'default'))

  test('include the defaults', async () => {
    await restApi.get('rooms/')
    expect(sent().headers.get('X-Test')).toBe('default')
  })

  test.each<[string, HeadersInit]>([
    ['an object', { 'x-test': 'own' }],
    ['pairs', [['x-test', 'own']]],
    ['Headers', new Headers({ 'x-test': 'own' })]
  ])('given as %s override the defaults', async (_, headers) => {
    await restApi.get('rooms/', { headers })
    expect(sent().headers.get('X-Test')).toBe('own')
  })
})

describe('CSRF token', () => {
  test('is sent to our own server, decoded', async () => {
    document.cookie = 'csrftoken=a%3Db'
    await restApi.post('rooms/')
    expect(sent().headers.get('X-CSRFTOKEN')).toBe('a=b')
  })

  test('is not sent to another origin', async () => {
    document.cookie = 'csrftoken=secret'
    await restApi.post('https://example.com/')
    expect(sent().url.href).toBe('https://example.com/')
    expect(sent().headers.has('X-CSRFTOKEN')).toBe(false)
  })

  test('is left out when there is no cookie', async () => {
    await restApi.post('rooms/')
    expect(sent().headers.has('X-CSRFTOKEN')).toBe(false)
  })
})

describe('response', () => {
  test.each([
    ['JSON', () => json({ pk: 1 }), { pk: 1 }],
    ['text', () => new Response('hello'), 'hello'],
    ['no content', () => new Response(null, { status: 204 }), undefined],
    ['an empty body', () => new Response(''), undefined]
  ])('with %s', async (_, response, expected) => {
    mockFetch.mockResolvedValueOnce(response())
    expect(await restApi.get('rooms/')).toEqual(expected)
  })

  test('with an error status rejects with its status and data', async () => {
    mockFetch.mockResolvedValueOnce(json({ title: ['Required'] }, 400))
    const error = await restApi.post('rooms/').catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 400, data: { title: ['Required'] } })
  })

  test('that never came rejects with a NetworkError', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(restApi.get('rooms/')).rejects.toBeInstanceOf(NetworkError)
  })

  test('to an aborted request rejects with the abort', async () => {
    const abort = Object.assign(new Error('Aborted'), { name: 'AbortError' })
    mockFetch.mockRejectedValueOnce(abort)
    await expect(restApi.get('rooms/')).rejects.toBe(abort)
  })

  test('is given to hooks, errors included, until they unsubscribe', async () => {
    const hook = vi.fn()
    const onResponse = vi.fn()
    const unsubscribe = addResponseHook(hook)
    const response = json({}, 500)
    mockFetch.mockResolvedValueOnce(response)
    await expect(restApi.get('rooms/', { onResponse })).rejects.toThrow()
    expect(hook).toHaveBeenCalledExactlyOnceWith(response)
    expect(onResponse).toHaveBeenCalledExactlyOnceWith(response)

    unsubscribe()
    await restApi.get('rooms/')
    expect(hook).toHaveBeenCalledOnce()
  })
})

describe('parseRestError', () => {
  const parse = (status: number, data: unknown) =>
    parseRestError(new ApiError(status, data, new Headers(), ''))

  test.each([
    ['403 with a reason', 403, { detail: 'Closed' }, 'Closed'],
    ['403 without a reason', 403, null, 'Forbidden (HTTP 403)'],
    ['401', 401, { detail: 'No' }, 'Unauthorized (HTTP 401)'],
    ['500', 500, '<html>', 'Server error (HTTP 500)'],
    ['a string', 400, 'Bad', 'Bad'],
    ['a long string', 400, 'x'.repeat(300), 'x'.repeat(200)],
    ['a list', 400, ['Bad'], 'Bad'],
    ['null', 400, null, 'Unknown error'],
    ['no data', 400, undefined, 'Unknown error']
  ])('%s is not about a field', (_, status, data, message) => {
    expect(parse(status, data)).toEqual({ non_field_errors: [message] })
  })

  test('fields always get a list of messages', () => {
    expect(
      parse(400, { title: ['Short', 'Bad'], body: 'Long', tags: { 0: 'Bad' } })
    ).toEqual({
      title: ['Short', 'Bad'],
      body: ['Long'],
      tags: ['{"0":"Bad"}']
    })
  })

  test('errors that are not from the server', () => {
    expect(parseRestError(new NetworkError())).toEqual({
      non_field_errors: ['No response from server']
    })
    expect(parseRestError(new Error('Bug'))).toEqual({
      non_field_errors: ['Unknown error']
    })
  })
})
