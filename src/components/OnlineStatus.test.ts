import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick, reactive, shallowRef } from 'vue'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

const socket = vi.hoisted(() => ({ connect: vi.fn(), close: vi.fn() }))

vi.mock('@/socket', async () => {
  const { shallowRef } = await import('vue')
  return { socket, socketState: shallowRef<number>() }
})

vi.mock('@/modules/auth/useAuthStore', () => ({
  // storeToRefs picks up refs held raw in a reactive object
  default: () => reactive({ isAuthenticated: shallowRef(true) })
}))

import { socketState } from '@/socket'

import OnlineStatus from './OnlineStatus.vue'

const MAX_RETRIES = 5

// They all watch the one socket state
enableAutoUnmount(afterEach)

async function setState(state: (typeof socketState)['value']) {
  socketState.value = state
  await nextTick()
}

/** Open, then get dropped by the server straight away */
async function openAndDrop() {
  await setState(WebSocket.OPEN)
  await setState(WebSocket.CLOSED)
}

/** Wait out the reconnect ticker, however long it currently is */
async function waitForReconnect() {
  await vi.advanceTimersByTimeAsync(2 ** MAX_RETRIES * 1000)
}

function mountStatus() {
  return mount(OnlineStatus, { global: { plugins: [vuetify, i18n] } })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  socketState.value = undefined
})

afterEach(() => {
  vi.useRealTimers()
})

test('gives up on a socket the server keeps dropping right after it opens', async () => {
  const wrapper = mountStatus()
  await flushPromises()
  socket.connect.mockClear()

  for (let i = 0; i < MAX_RETRIES; i++) {
    await openAndDrop()
    await waitForReconnect()
  }
  expect(socket.connect).toHaveBeenCalledTimes(MAX_RETRIES)

  // One more drop, and we stop
  await openAndDrop()
  await waitForReconnect()
  expect(socket.connect).toHaveBeenCalledTimes(MAX_RETRIES)
  expect(wrapper.text()).toContain("Couldn't establish server connection")
})

test('a connection that stays up gets a fresh round of retries', async () => {
  mountStatus()
  await flushPromises()
  socket.connect.mockClear()

  for (let i = 0; i < MAX_RETRIES; i++) {
    await openAndDrop()
    await waitForReconnect()
  }
  // Up long enough to count as working
  await setState(WebSocket.OPEN)
  await vi.advanceTimersByTimeAsync(10_000)
  await setState(WebSocket.CLOSED)
  // Back to the first, short wait
  await vi.advanceTimersByTimeAsync(2_000)
  expect(socket.connect).toHaveBeenCalledTimes(MAX_RETRIES + 1)
})
