import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { computed } from 'vue'

import { ApiError, NetworkError } from '@/utils/restApi'

import type { ElectoralRegister } from './types'

const { mockList, mockRetrieve, changedHandlers } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockRetrieve: vi.fn(),
  changedHandlers: [] as ((er: { pk: number }) => void)[]
}))

vi.mock('../contentTypes', () => ({
  electoralRegisterType: {
    api: { retrieve: mockRetrieve, list: mockList },
    updateMap: vi.fn(),
    onChanged: (handler: (er: { pk: number }) => void) => {
      changedHandlers.push(handler)
    }
  },
  erMethodType: { api: { list: vi.fn() } }
}))

import useERStore from './useERStore'

const PK = 24
/** Longer than the jitter fetchRegister waits before asking */
const JITTER_MS = 1_500

const register = { pk: PK, weights: [] } as unknown as ElectoralRegister
const serverError = () => new ApiError(500, '', new Headers(), '500')

/** Ask for the register, and wait out the jitter */
async function ask(store: ReturnType<typeof useERStore>) {
  const result = store.getRegister(PK)
  await vi.advanceTimersByTimeAsync(JITTER_MS)
  return result
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mockList.mockReset()
  mockRetrieve.mockReset()
  changedHandlers.length = 0
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('getRegister', () => {
  test('fetches a missing register once, then serves it', async () => {
    mockRetrieve.mockResolvedValue(register)
    const store = useERStore()
    expect(await ask(store)).toBeUndefined()
    expect(store.getRegister(PK)).toBe(register)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)
  })

  test('backs off after a server error instead of asking on every call', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0) // Jitter is always 250 ms
    mockRetrieve.mockRejectedValue(serverError())
    const store = useERStore()

    /** Let time pass while recomputing every 250 ms, as a poll list might */
    async function keepAsking(ms: number) {
      for (let t = 0; t < ms; t += 250) {
        store.getRegister(PK)
        await vi.advanceTimersByTimeAsync(250)
      }
    }

    await keepAsking(250)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)

    // First back off is 10 s, plus jitter
    await keepAsking(9_750)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)
    await keepAsking(500)
    expect(mockRetrieve).toHaveBeenCalledTimes(2)

    // The next one is longer: 20 s
    await keepAsking(19_500)
    expect(mockRetrieve).toHaveBeenCalledTimes(2)
    await keepAsking(750)
    expect(mockRetrieve).toHaveBeenCalledTimes(3)
  })

  test.each([
    ['server', serverError()],
    ['network', new NetworkError()]
  ])('retries by itself after a %s error', async (_, error) => {
    mockRetrieve.mockRejectedValueOnce(error)
    mockRetrieve.mockResolvedValue(register)
    const store = useERStore()
    // Cached until the register arrives, so it won't ask a second time
    const cached = computed(() => store.getRegister(PK))
    expect(cached.value).toBeUndefined()
    await vi.advanceTimersByTimeAsync(JITTER_MS)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)
    expect(cached.value).toBeUndefined()

    await vi.advanceTimersByTimeAsync(10_000 + JITTER_MS)
    expect(mockRetrieve).toHaveBeenCalledTimes(2)
    expect(cached.value).toBe(register)
  })

  test('backs off after a network error too', async () => {
    mockRetrieve.mockRejectedValue(new NetworkError())
    const store = useERStore()
    await ask(store)
    await ask(store)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)
  })

  test('never asks again after a client error', async () => {
    mockRetrieve.mockRejectedValue(new ApiError(404, '', new Headers(), '404'))
    const store = useERStore()
    await ask(store)
    await vi.advanceTimersByTimeAsync(60 * 60_000)
    await ask(store)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)
  })

  test('a successful fetch clears the failure', async () => {
    mockRetrieve.mockRejectedValueOnce(serverError())
    mockRetrieve.mockResolvedValue(register)
    const store = useERStore()
    await ask(store)
    await vi.advanceTimersByTimeAsync(10_000)
    await ask(store)
    expect(store.getRegister(PK)).toBe(register)
    expect(mockRetrieve).toHaveBeenCalledTimes(2)
  })

  test('a register arriving over the socket clears the failure', async () => {
    mockRetrieve.mockRejectedValueOnce(serverError())
    mockRetrieve.mockResolvedValue(register)
    const store = useERStore()
    await ask(store)
    // Arrived, then went away again: asking is fine at once
    for (const handler of changedHandlers) handler({ pk: PK })
    await ask(store)
    expect(mockRetrieve).toHaveBeenCalledTimes(2)
  })

  test('a register arriving over the socket cancels the retry', async () => {
    mockRetrieve.mockRejectedValue(serverError())
    const store = useERStore()
    await ask(store)
    for (const handler of changedHandlers) handler({ pk: PK })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(mockRetrieve).toHaveBeenCalledTimes(1)
  })

  test('a register arriving with the meeting cancels the retry', async () => {
    mockRetrieve.mockRejectedValue(serverError())
    mockList.mockResolvedValue([register])
    const store = useERStore()
    await ask(store)
    expect(vi.getTimerCount()).toBe(1)
    await store.fetchMeetingRegisters(1)
    expect(vi.getTimerCount()).toBe(0)
    expect(store.getRegister(PK)).toBe(register)
  })
})
