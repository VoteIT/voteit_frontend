import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, test, vi } from 'vitest'

type SocketHandler = (msg: { action: string; payload: object }) => void

// Content types listening to the socket, by name
const { typeHandlers } = vi.hoisted(() => ({
  typeHandlers: new Map<string, SocketHandler>()
}))

vi.mock('@/socket', () => ({
  socket: {
    registerTypeHandler: (name: string, handler: SocketHandler) =>
      typeHandlers.set(name, handler)
  }
}))
vi.mock('@/utils/restApi', () => ({
  default: { get: vi.fn(), patch: vi.fn() },
  isApiError: (e: unknown) => !!e && typeof e === 'object' && 'status' in e
}))

const submitLogin = vi.hoisted(() => vi.fn())
vi.mock('@/modules/auth/submitLogin', () => ({ default: submitLogin }))

import restApi from '@/utils/restApi'

import useOrgStore from './useOrgStore'

const ORGANISATION = { pk: 1, title: 'Test org' }

const get = vi.mocked(restApi.get)
const patch = vi.mocked(restApi.patch)

/** Deliver a socket message to the organisation content type */
function socketHandler(msg: Parameters<SocketHandler>[0]) {
  typeHandlers.get('organisation')!(msg)
}

/** What the backend sends on the organisation channel */
function send(action: 'changed', payload: object) {
  socketHandler({ action, payload })
}

beforeEach(() => {
  setActivePinia(createPinia())
  get.mockReset()
  patch.mockReset()
  get.mockResolvedValue(ORGANISATION)
})

test('the boot fetch puts the organisation in the store', async () => {
  const store = useOrgStore()
  expect(store.organisation).toBeUndefined()

  // What startAppLoad does, before the first route is loaded
  await store.fetchOrganisation()

  expect(store.organisation).toEqual(ORGANISATION)
  expect(store.organisationIsUnavailable).toBe(false)
})

test('a domain with no organisation is marked unavailable', async () => {
  get.mockRejectedValue({ status: 404 })
  const store = useOrgStore()

  await store.fetchOrganisation()

  expect(store.organisationIsUnavailable).toBe(true)
  expect(store.organisation).toBeUndefined()
})

test('a fetch failure other than 404 is left to the caller', async () => {
  get.mockRejectedValue({ status: 500 })
  const store = useOrgStore()

  await expect(store.fetchOrganisation()).rejects.toEqual({ status: 500 })

  // Neither fetched nor known to be unavailable
  expect(store.organisation).toBeUndefined()
  expect(store.organisationIsUnavailable).toBe(false)
})

test('an edit made elsewhere arrives over the socket', async () => {
  const store = useOrgStore()
  await store.fetchOrganisation()

  send('changed', { ...ORGANISATION, title: 'Renamed by someone else' })

  expect(store.organisation).toEqual({
    ...ORGANISATION,
    title: 'Renamed by someone else'
  })
  // The socket carries the change; nothing is re-fetched over REST
  expect(get).toHaveBeenCalledTimes(1)
})

test('an organisation arriving over the socket needs no fetch first', () => {
  const store = useOrgStore()

  send('changed', ORGANISATION)

  expect(store.organisation).toEqual(ORGANISATION)
  expect(get).not.toHaveBeenCalled()
})

test('an edit of our own is stored from the response', async () => {
  patch.mockResolvedValue({ ...ORGANISATION, body: 'New body' })
  const store = useOrgStore()
  await store.fetchOrganisation()

  await store.updateOrganisation({ body: 'New body' })

  expect(patch).toHaveBeenCalledWith('organisation/change/', {
    body: 'New body'
  })
  expect(store.organisation).toEqual({ ...ORGANISATION, body: 'New body' })
})

const IDPROXY = {
  provider_id: 'idproxy',
  title: 'VoteIT ID',
  login_url: '/login/idproxy/',
  profile_url: 'https://id.example.com/',
  logout_url: 'https://id.example.com/log-out',
  scope: ['email']
}
const SCOUTID = {
  provider_id: 'scoutid',
  title: 'ScoutID',
  login_url: '/login/scoutid/',
  profile_url: null,
  logout_url: null,
  scope: ['openid', 'email']
}

/** What the boot fetch brings back for an organisation with these providers. */
async function withProviders(...providers: object[]) {
  get.mockResolvedValue({ ...ORGANISATION, active: true, providers })
  const store = useOrgStore()
  await store.fetchOrganisation()
  return store
}

test('providers keep the order the backend sent, primary first', async () => {
  const store = await withProviders(SCOUTID, IDPROXY)

  expect(store.providers.map((p) => p.provider_id)).toEqual([
    'scoutid',
    'idproxy'
  ])
  expect(store.primaryProvider).toEqual(SCOUTID)
})

test('an organisation with no providers offers nothing to click', async () => {
  const store = await withProviders()

  expect(store.primaryProvider).toBeUndefined()
})

test('scopes are the union across the providers', async () => {
  const store = await withProviders(IDPROXY, SCOUTID)

  expect(store.scopes.toSorted()).toEqual(['email', 'openid'])
})

test('a login carries where to come back to', async () => {
  const store = await withProviders(SCOUTID)

  store.startLogin(SCOUTID, '/m/1/a-meeting')
  expect(submitLogin).toHaveBeenLastCalledWith('/login/scoutid/', {
    next: '/m/1/a-meeting'
  })
  // The front page is where they'd land anyway
  store.startLogin(SCOUTID, '/')
  expect(submitLogin).toHaveBeenLastCalledWith('/login/scoutid/', {})
})

test('starting a login comes back to this page by default', async () => {
  const { location: realLocation } = window
  vi.stubGlobal('location', { pathname: '/here' })
  const store = await withProviders(IDPROXY, SCOUTID)

  store.startLogin(SCOUTID)

  expect(submitLogin).toHaveBeenLastCalledWith('/login/scoutid/', {
    next: '/here'
  })
  vi.stubGlobal('location', realLocation)
})

/** An organisation component, as the backend serializes it */
const REPEATED_IRV = {
  pk: 1,
  component_name: 'repeated_irv',
  enabled: true,
  is_valid: true,
  organisation: 1,
  settings: null
}

test.each([
  ['enabled', {}, true],
  ['disabled', { enabled: false }, false],
  ['invalid', { is_valid: false }, false],
  ['another', { component_name: 'flash_message' }, false]
])('getting a component by name: %s', async (_, override, found) => {
  const component = { ...REPEATED_IRV, ...override }
  get.mockResolvedValue({ ...ORGANISATION, components: [component] })
  const store = useOrgStore()
  await store.fetchOrganisation()

  expect(store.getOrganisationComponent('repeated_irv')).toEqual(
    found ? component : undefined
  )
})
