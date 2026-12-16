import { beforeEach, describe, expect, test, vi } from 'vitest'
import ContentType, { BaseContentType } from './ContentType'

// --- Module mocks ---
// vi.mock calls are hoisted above imports, so variables used inside factories
// must be declared with vi.hoisted() to be available at hoist time.

const {
  mockSocket,
  mockRegisterTypeHandler,
  MockContentAPI,
  MockChannel,
  mockUseStateMachine,
  mockContentCleanup,
  mockUseContextRoles,
  mockSetUser
} = vi.hoisted(() => {
  const mockApiInstance = {
    add: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    list: vi.fn(),
    listAction: vi.fn()
  }

  const mockRegisterTypeHandler = vi.fn()
  return {
    mockSocket: {
      registerTypeHandler: mockRegisterTypeHandler,
      readyState: undefined as number | undefined
    },
    mockRegisterTypeHandler,
    MockContentAPI: vi.fn(function () {
      return mockApiInstance
    }),
    MockChannel: vi.fn(function () {
      return {}
    }),
    mockUseStateMachine: vi.fn(() => ({})),
    mockContentCleanup: { register: vi.fn() },
    mockUseContextRoles: vi.fn(() => ({ set: vi.fn() })),
    mockSetUser: vi.fn()
  }
})

vi.mock('@/socket', () => ({ socket: mockSocket }))
vi.mock('./ContentAPI', () => ({ default: MockContentAPI }))
vi.mock('./Channel', () => ({ default: MockChannel }))
vi.mock('@/composables/useStateMachine', () => ({
  default: mockUseStateMachine
}))
vi.mock('./contentCleanup', () => ({ default: mockContentCleanup }))
vi.mock('@/composables/useContextRoles', () => ({
  default: mockUseContextRoles
}))
vi.mock('@/modules/organisations/useUserDetails', () => ({
  default: () => ({ setUser: mockSetUser })
}))

// --- Helpers ---

function captureSocketHandler() {
  const calls = mockRegisterTypeHandler.mock.calls
  return calls[calls.length - 1][1] as (msg: {
    action: string
    payload: unknown
  }) => void
}

// --- Tests ---

beforeEach(() => {
  vi.clearAllMocks()
})

describe('BaseContentType', () => {
  test('listens to the socket once, when the first handler is registered', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    expect(mockRegisterTypeHandler).not.toHaveBeenCalled()

    ct.on('changed', vi.fn()).on('deleted', vi.fn())

    expect(mockRegisterTypeHandler).toHaveBeenCalledExactlyOnceWith(
      'mytype',
      expect.any(Function)
    )
  })

  test('name returns the content type name', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    expect(ct.name).toBe('mytype')
  })

  test('handleMessage dispatches to registered handler', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    const handler = vi.fn()
    ct.on('changed', handler)

    captureSocketHandler()({ action: 'changed', payload: { pk: 1 } })

    expect(handler).toHaveBeenCalledWith({ pk: 1 })
  })

  test('handleMessage dispatches to every registered handler', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    const first = vi.fn()
    const second = vi.fn()
    ct.on('changed', first).on('changed', second)

    captureSocketHandler()({ action: 'changed', payload: { pk: 1 } })

    expect(first).toHaveBeenCalledWith({ pk: 1 })
    expect(second).toHaveBeenCalledWith({ pk: 1 })
  })

  test('handleMessage drops a message no handler takes, with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ct = new BaseContentType({ name: 'mytype' })
    const handler = vi.fn()
    ct.on('changed', handler)
    const socketHandler = captureSocketHandler()

    socketHandler({ action: 'deleted', payload: { pk: 1 } })
    ct.on('deleted', handler)

    expect(handler).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(
      "No handler for 'mytype.deleted', message dropped"
    )
    warn.mockRestore()
  })

  test('on warns when registering after the socket connected', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ct = new BaseContentType({ name: 'mytype' })
    ct.on('changed', vi.fn())
    expect(warn).not.toHaveBeenCalled()

    mockSocket.readyState = WebSocket.OPEN
    ct.on('deleted', vi.fn())

    expect(warn).toHaveBeenCalledWith(
      "Handler for 'mytype.deleted' registered after the socket connected: messages before it were dropped"
    )
    mockSocket.readyState = undefined
    warn.mockRestore()
  })

  test('onChanged registers handler for changed events', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    const handler = vi.fn()
    ct.onChanged(handler)

    captureSocketHandler()({ action: 'changed', payload: { pk: 1 } })

    expect(handler).toHaveBeenCalledWith({ pk: 1 })
  })

  test('onDeleted registers handler for deleted events', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    const handler = vi.fn()
    ct.onDeleted(handler)

    captureSocketHandler()({ action: 'deleted', payload: { pk: 5 } })

    expect(handler).toHaveBeenCalledWith({ pk: 5 })
  })

  test('api throws when no restEndpoint is configured', () => {
    const ct = new BaseContentType({ name: 'mytype' })
    expect(() => ct.api).toThrow(
      'Content Api not configured for Content Type mytype'
    )
  })

  test('api returns a ContentAPI instance with the configured endpoint', () => {
    const ct = new BaseContentType({ name: 'mytype', restEndpoint: 'my/' })
    ct.api
    expect(MockContentAPI).toHaveBeenCalledWith('my/')
  })

  test('api getter caches the ContentAPI instance', () => {
    const ct = new BaseContentType({ name: 'mytype', restEndpoint: 'my/' })
    const first = ct.api
    const second = ct.api
    expect(first).toBe(second)
    expect(MockContentAPI).toHaveBeenCalledTimes(1)
  })
})

describe('ContentType', () => {
  test('rolesApi throws if no roles are configured', () => {
    const ct = new ContentType({ name: 'mytype' })
    expect(() => ct.rolesApi).toThrow('ContentType has no roles')
  })

  test('rolesApi returns a ContentAPI pointing at the roles endpoint', () => {
    const ct = new ContentType({
      name: 'mytype',
      roles: { definitions: {}, endpoint: 'roles/' }
    })
    ct.rolesApi
    expect(MockContentAPI).toHaveBeenCalledWith('roles/')
  })

  test('rolesApi getter caches the instance', () => {
    const ct = new ContentType({
      name: 'mytype',
      roles: { definitions: {}, endpoint: 'roles/' }
    })
    expect(ct.rolesApi).toBe(ct.rolesApi)
    expect(MockContentAPI).toHaveBeenCalledTimes(1)
  })

  test('getRole throws when no role definitions are available', () => {
    const ct = new ContentType({ name: 'mytype' })
    expect(() => ct.getRole('admin' as never)).toThrow('No role definitions')
  })

  test('getRole returns the matching role definition', () => {
    const adminDef = { label: 'Admin' } as any
    const ct = new ContentType({
      name: 'mytype',
      roles: { definitions: { admin: adminDef }, endpoint: 'roles/' }
    })
    expect(ct.getRole('admin' as never)).toBe(adminDef)
  })

  test('updateMap keeps the map in sync with changed and deleted events', () => {
    const ct = new ContentType({ name: 'mytype' })
    const map = new Map<number, { pk: number; state?: string }>()
    ct.updateMap(map)

    const socketHandler = captureSocketHandler()
    socketHandler({ action: 'changed', payload: { pk: 1, state: 'draft' } })
    expect(map.get(1)).toEqual({ pk: 1, state: 'draft' })

    socketHandler({ action: 'changed', payload: { pk: 1, state: 'published' } })
    expect(map.get(1)).toEqual({ pk: 1, state: 'published' })

    socketHandler({ action: 'deleted', payload: { pk: 1 } })
    expect(map.has(1)).toBe(false)
  })

  test('handlers chained after updateMap run alongside it', () => {
    const ct = new ContentType({ name: 'mytype' })
    const map = new Map<number, { pk: number }>([[1, { pk: 1 }]])
    const onDeleted = vi.fn()
    ct.updateMap(map).onDeleted(onDeleted)

    captureSocketHandler()({ action: 'deleted', payload: { pk: 1 } })

    expect(map.has(1)).toBe(false)
    expect(onDeleted).toHaveBeenCalledWith({ pk: 1 })
  })

  test('updateMap registers channelMap with contentCleanup when provided', () => {
    const ct = new ContentType({ name: 'mytype' })
    const map = new Map<number, { pk: number; state?: string }>()
    const channelMap = { meeting: 'meeting' } as any
    ct.updateMap(map, channelMap)
    expect(mockContentCleanup.register).toHaveBeenCalledWith(map, channelMap)
  })

  test('updateMap skips contentCleanup when no channelMap is provided', () => {
    const ct = new ContentType({ name: 'mytype' })
    ct.updateMap(new Map())
    expect(mockContentCleanup.register).not.toHaveBeenCalled()
  })

  test('sm throws when no states are configured', () => {
    const ct = new ContentType({ name: 'mytype' })
    expect(() => ct.sm).toThrow('has no registered state machine')
  })

  test('sm calls useStateMachine composable with states name, meta and api', () => {
    const states = {
      name: 'MyMachine',
      meta: { draft: { icon: 'mdi-draft' } }
    } as any
    const ct = new ContentType({ name: 'mytype', restEndpoint: 'my/', states })
    void ct.sm
    expect(mockUseStateMachine).toHaveBeenCalledWith(
      states.name,
      states.meta,
      expect.anything()
    )
  })

  test('sm getter caches the result', () => {
    const states = { name: 'MyMachine', meta: {} } as any
    const ct = new ContentType({ name: 'mytype', restEndpoint: 'my/', states })
    expect(ct.sm).toBe(ct.sm)
    expect(mockUseStateMachine).toHaveBeenCalledTimes(1)
  })

  test('useContextRoles throws when no roles are configured', () => {
    const ct = new ContentType({ name: 'mytype' })
    expect(() => ct.useContextRoles()).toThrow(
      'not configured to have context roles'
    )
  })

  test('useContextRoles delegates to useContextRoles composable with the content type name', () => {
    const ct = new ContentType({
      name: 'mytype',
      roles: { definitions: {}, endpoint: 'roles/' }
    })
    ct.useContextRoles()
    expect(mockUseContextRoles).toHaveBeenCalledWith('mytype')
  })
})
