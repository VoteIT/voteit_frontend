import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import useLogoutOnClose from './useLogoutOnClose'

const logout = vi.fn(async () => {})
const fetchAuthenticatedUser = vi.fn()
vi.mock('./useAuthStore', () => ({
  default: () => ({ logout, fetchAuthenticatedUser })
}))

let wrapper: ReturnType<typeof mount> | undefined

function setup(enabled = true) {
  wrapper = mount({
    setup: () => useLogoutOnClose(() => enabled),
    template: '<div />'
  })
}

function navigate(sameDocument: boolean) {
  window.navigation.dispatchEvent(
    Object.assign(new Event('navigate'), { destination: { sameDocument } })
  )
}

const close = () => window.dispatchEvent(new Event('pagehide'))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('navigation', new EventTarget())
})

afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
})

test('closing logs out, in a request that outlives the page', () => {
  setup()
  close()
  expect(logout).toHaveBeenCalledExactlyOnceWith({ keepalive: true })
})

test('nothing happens when not enabled', () => {
  setup(false)
  close()
  expect(logout).not.toHaveBeenCalled()
})

test('nothing happens once unmounted', () => {
  setup()
  wrapper!.unmount()
  close()
  expect(logout).not.toHaveBeenCalled()
})

test('a reload or link from the page itself keeps the session', () => {
  setup()
  navigate(false)
  close()
  expect(logout).not.toHaveBeenCalled()
})

test('navigation within the app does not count as leaving', () => {
  setup()
  navigate(true)
  close()
  expect(logout).toHaveBeenCalled()
})

test('a page restored from the back/forward cache refetches the user', () => {
  setup()
  window.dispatchEvent(
    Object.assign(new Event('pageshow'), { persisted: true })
  )
  expect(fetchAuthenticatedUser).toHaveBeenCalled()
})
