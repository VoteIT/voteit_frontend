import { WS } from 'vitest-websocket-mock'

if (!global.WS)
  global.WS = new WS('ws://localhost:3000/ws/', { jsonProtocol: true })

// happy-dom defines CSS as a getter-only property on window, so it can't be assigned
Object.defineProperty(global, 'CSS', {
  configurable: true,
  value: {
    supports() {
      return false
    }
  }
})

// Tests must never reach the network. Reject instead, so an unmocked request
// surfaces as a failure rather than a real (and possibly hanging) connection.
// Override per test with vi.stubGlobal('fetch', ...) where a response is needed.
global.fetch = () =>
  Promise.reject(new Error('Unmocked fetch in test — mock @/utils/restApi'))

// Missing in happy-dom, but used by Vuetify overlays, such as v-menu
Object.defineProperty(global, 'visualViewport', {
  configurable: true,
  writable: true,
  value: new EventTarget()
})
