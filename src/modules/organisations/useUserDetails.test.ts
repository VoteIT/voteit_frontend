import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { computed, nextTick, ref } from 'vue'

import { IUser } from './types'

const { mockGet, mockRegisterTypeHandler } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockRegisterTypeHandler: vi.fn()
}))

vi.mock('@/utils/restApi', () => ({ default: { get: mockGet } }))
vi.mock('@/socket', () => ({
  socket: { registerTypeHandler: mockRegisterTypeHandler }
}))

const DEBOUNCE = 50

function makeUser(pk: number): IUser {
  return {
    pk,
    first_name: `First${pk}`,
    last_name: `Last${pk}`,
    image: null,
    img_url: null,
    userid: `user${pk}`
  }
}

/** Respond with a role entry for each requested user id. */
function respondWithRequestedUsers() {
  mockGet.mockImplementation(
    async (_ep: string, { params }: { params: { user_id_in: string } }) =>
      params.user_id_in.split(',').map((pk) => ({ user: makeUser(Number(pk)) }))
  )
}

let useUserDetails: typeof import('./useUserDetails').default
let CHUNK_SIZE: number
let sendSocketMessage: (msg: { action: string; payload: unknown }) => void

beforeEach(async () => {
  vi.useFakeTimers()
  mockGet.mockReset()
  mockRegisterTypeHandler.mockReset()
  respondWithRequestedUsers()
  // The composable keeps module-level state, so every test gets a fresh module
  vi.resetModules()
  ;({ default: useUserDetails, CHUNK_SIZE } = await import('./useUserDetails'))
  sendSocketMessage = mockRegisterTypeHandler.mock.calls.find(
    ([name]) => name === 'user'
  )![1]
})

afterEach(() => {
  vi.useRealTimers()
})

test('batches users requested within the debounce window into one request', async () => {
  const { getUser } = useUserDetails()
  expect(getUser(1)).toBeUndefined()
  expect(getUser(2)).toBeUndefined()
  expect(getUser(1)).toBeUndefined()
  expect(mockGet).not.toHaveBeenCalled()

  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).toHaveBeenCalledOnce()
  expect(mockGet).toHaveBeenCalledWith('organisation-roles/', {
    params: { context: undefined, user_id_in: '1,2' }
  })
  expect(getUser(1)).toEqual(makeUser(1))
  expect(getUser(2)).toEqual(makeUser(2))
})

test('restarts the debounce window when a new user is requested', async () => {
  const { getUser } = useUserDetails()
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE - 10)
  getUser(2)
  await vi.advanceTimersByTimeAsync(DEBOUNCE - 10)
  expect(mockGet).not.toHaveBeenCalled()

  await vi.advanceTimersByTimeAsync(10)
  expect(mockGet).toHaveBeenCalledOnce()
  expect(mockGet.mock.calls[0][1].params.user_id_in).toBe('1,2')
})

test('splits large batches into chunks', async () => {
  const { getUser } = useUserDetails()
  const pks = Array.from({ length: CHUNK_SIZE * 2 + 1 }, (_, i) => i + 1)
  for (const pk of pks) getUser(pk)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).toHaveBeenCalledTimes(3)
  const chunks = mockGet.mock.calls.map(([, { params }]) =>
    params.user_id_in.split(',').map(Number)
  )
  expect(chunks.map((chunk) => chunk.length)).toEqual([
    CHUNK_SIZE,
    CHUNK_SIZE,
    1
  ])
  expect(chunks.flat()).toEqual(pks)
  for (const pk of pks) expect(getUser(pk)).toEqual(makeUser(pk))
})

test('a failed chunk does not drop the others', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network error'))
  const { getUser } = useUserDetails()
  const pks = Array.from({ length: CHUNK_SIZE + 1 }, (_, i) => i + 1)
  for (const pk of pks) getUser(pk)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).toHaveBeenCalledTimes(2)
  expect(getUser(1)).toBeUndefined()
  expect(getUser(CHUNK_SIZE + 1)).toEqual(makeUser(CHUNK_SIZE + 1))
})

test('getUser is reactive in computed', async () => {
  const { getUser } = useUserDetails()
  const name = computed(() => getUser(1)?.first_name)
  expect(name.value).toBeUndefined()

  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(name.value).toBe('First1')
})

test('does not fetch users already loaded', async () => {
  const { getUser } = useUserDetails()
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  mockGet.mockClear()

  expect(getUser(1)).toEqual(makeUser(1))
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(mockGet).not.toHaveBeenCalled()
})

test('setUser stores a user without fetching', async () => {
  const { getUser, setUser } = useUserDetails()
  setUser(makeUser(5))
  expect(getUser(5)).toEqual(makeUser(5))

  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(mockGet).not.toHaveBeenCalled()
})

test('fetches meeting users from the meeting roles endpoint', async () => {
  const { getUser } = useUserDetails(7)
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).toHaveBeenCalledWith('meeting-roles/', {
    params: { context: 7, user_id_in: '1' }
  })
})

test('queues each context separately', async () => {
  useUserDetails().getUser(1)
  useUserDetails(7).getUser(2)
  useUserDetails(8).getUser(3)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).toHaveBeenCalledTimes(3)
  expect(mockGet).toHaveBeenCalledWith('organisation-roles/', {
    params: { context: undefined, user_id_in: '1' }
  })
  expect(mockGet).toHaveBeenCalledWith('meeting-roles/', {
    params: { context: 7, user_id_in: '2' }
  })
  expect(mockGet).toHaveBeenCalledWith('meeting-roles/', {
    params: { context: 8, user_id_in: '3' }
  })
})

test('fetches users requested during a request once it finishes', async () => {
  let resolveFirst!: (value: unknown) => void
  mockGet.mockImplementationOnce(
    () => new Promise((resolve) => (resolveFirst = resolve))
  )
  const { getUser } = useUserDetails()
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(mockGet).toHaveBeenCalledOnce()

  getUser(2)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  // Still waiting for the first request
  expect(mockGet).toHaveBeenCalledOnce()

  resolveFirst([{ user: makeUser(1) }])
  await vi.advanceTimersByTimeAsync(0)

  expect(mockGet).toHaveBeenCalledTimes(2)
  expect(mockGet.mock.calls[1][1].params.user_id_in).toBe('2')
  expect(getUser(1)).toEqual(makeUser(1))
  expect(getUser(2)).toEqual(makeUser(2))
})

test('keeps working after a failed request', async () => {
  mockGet.mockRejectedValueOnce(new Error('Network error'))
  const { getUser } = useUserDetails()
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(getUser(1)).toBeUndefined()

  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(mockGet).toHaveBeenCalledTimes(2)
  expect(getUser(1)).toEqual(makeUser(1))
})

test('drops the queue of the previous meeting when the meeting changes', async () => {
  const meetingId = ref(7)
  const { getUser } = useUserDetails(meetingId)
  getUser(1)
  meetingId.value = 8
  await nextTick()
  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).not.toHaveBeenCalled()

  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(mockGet).toHaveBeenCalledOnce()
  expect(mockGet).toHaveBeenCalledWith('meeting-roles/', {
    params: { context: 8, user_id_in: '1' }
  })
})

test('accepts a getter for the meeting id', async () => {
  const { getUser } = useUserDetails(() => 9)
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)

  expect(mockGet).toHaveBeenCalledWith('meeting-roles/', {
    params: { context: 9, user_id_in: '1' }
  })
})

test('socket invalidation removes the user, so it is fetched again', async () => {
  const { getUser } = useUserDetails()
  getUser(1)
  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(getUser(1)).toBeDefined()

  sendSocketMessage({ action: 'inv', payload: { pk: 1 } })
  expect(getUser(1)).toBeUndefined()

  await vi.advanceTimersByTimeAsync(DEBOUNCE)
  expect(mockGet).toHaveBeenCalledTimes(2)
  expect(getUser(1)).toEqual(makeUser(1))
})

test('warns about unknown socket actions', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  sendSocketMessage({ action: 'other', payload: {} })
  expect(warn).toHaveBeenCalledWith("Got unknown user message type 'other'")
  warn.mockRestore()
})
