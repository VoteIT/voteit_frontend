import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, shallowRef } from 'vue'
import {
  VAlert,
  VBtn,
  VListItem,
  VProgressCircular,
  VTab
} from 'vuetify/components'

// First: it forms an import cycle with ContentType, which is left half evaluated if entered there
import '@/composables/useContextRoles'
import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import type { IMeetingRoom } from '../rooms/types'

import { speakerAnnotationRegistry } from './registry'
import SpeakerHistory from './SpeakerHistory.vue'
import type { SpeakerHistory as HistoryEntry, SpeakerSystem } from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { request, typeHandlers } = vi.hoisted(() => ({
  request: vi.fn(),
  // Content types listening to the socket, by name
  typeHandlers: new Map<string, SocketHandler>()
}))
const isModerator = shallowRef(false)

vi.mock('@/socket', () => ({
  socket: {
    onReadyStateChanged: vi.fn(),
    registerTypeHandler: (name: string, handler: SocketHandler) =>
      typeHandlers.set(name, handler)
  }
}))
vi.mock('@/utils/restApi', async (original) => ({
  ...(await original<object>()),
  default: { request }
}))
vi.mock('../auth/useAuthStore', () => ({
  default: () => ({ isAnonymous: false, user: { pk: 1 } })
}))
vi.mock('../meetings/useMeeting', () => ({
  default: () => ({ isModerator: computed(() => isModerator.value) })
}))
vi.mock('../rooms/useRoomStore', () => ({
  default: () => ({
    getRoom: (pk: number) =>
      pk in ROOM_TITLES
        ? ({ pk, title: ROOM_TITLES[pk] } as IMeetingRoom)
        : undefined
  })
}))
vi.mock('@/components/User.vue', () => ({
  default: { props: ['pk'], template: '<span>User {{ pk }}</span>' }
}))

// Missing in happy-dom, but used by v-menu
vi.stubGlobal('visualViewport', new EventTarget())

const ROOM_TITLES: Record<number, string> = {
  20: 'Main hall',
  21: 'Annex',
  23: 'Room 10',
  24: 'room 2'
}
const MAIN_HALL = 20
const ANNEX = 21
const UNKNOWN_ROOM = 22
const ROOM_10 = 23
const ROOM_2 = 24
const SYSTEM = 30
const OTHER_SYSTEM = 31

// Fetched history is kept by meeting, so each test has a meeting of its own
let meeting = 100

enableAutoUnmount(afterEach)

speakerAnnotationRegistry.register({
  checkActive: (pk) => pk === meeting,
  *iterAnnotations(_, user) {
    yield { icon: 'mdi-tag', text: `Note on ${user}` }
  }
})

function setSystem(pk: number, room: number, values: object = {}) {
  typeHandlers.get('speaker_system')!({
    action: 'changed',
    payload: { pk, meeting, room, ...values } as SpeakerSystem
  })
}

function entry(
  user: number,
  times_spoken: number,
  seconds_spoken: number
): HistoryEntry {
  return { user, times_spoken, seconds_spoken }
}

/** Let the next request fail, which also logs a warning */
function failOnce() {
  vi.spyOn(console, 'warn').mockImplementationOnce(() => {})
  request.mockRejectedValueOnce(new Error('No response from server'))
}

/** Params of the requests sent for history */
const requests = () =>
  request.mock.calls.map(([{ method, params, url }]) => {
    expect([method, url]).toEqual(['get', 'speaker-history/'])
    return params
  })

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  meeting++
  isModerator.value = false
  request.mockReset()
  request.mockResolvedValue([])
})

async function mountHistory() {
  const wrapper = mount(SpeakerHistory, {
    attachTo: document.body,
    props: { meetingId: meeting },
    global: { plugins: [vuetify, i18n] }
  })
  await flushPromises()
  const tabs = () => wrapper.findAllComponents(VTab)
  const download = () =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === 'Download')
  return {
    download,
    /** Links in the download menu */
    async downloadLinks() {
      await download()!.trigger('click')
      await flushPromises()
      return wrapper
        .findAllComponents(VListItem)
        .map((i) => [i.props('title'), new URL(i.props('href')!).pathname])
    },
    /** Error message shown, if any */
    error: () => {
      const alert = wrapper.findComponent(VAlert)
      return alert.exists() ? alert.props('text') : undefined
    },
    headers: () => wrapper.findAll('th').map((th) => th.text()),
    isLoading: () => wrapper.findComponent(VProgressCircular).exists(),
    /** User, times and time spoken of each row */
    rows: () =>
      wrapper.findAll('tbody tr').map((tr) => [
        tr.find('span').text(),
        ...tr
          .findAll('td')
          .slice(1)
          .map((td) => td.text())
      ]),
    async selectTab(text: string) {
      await tabs()
        .find((tab) => tab.text() === text)!
        .trigger('click')
      await flushPromises()
    },
    tabs: () => tabs().map((tab) => tab.text()),
    wrapper
  }
}

describe('table', () => {
  beforeEach(() => setSystem(SYSTEM, MAIN_HALL))

  test('has those who have spoken the longest first', async () => {
    request.mockResolvedValue([
      entry(11, 3, 59),
      entry(12, 1, 3661),
      entry(13, 2, 60)
    ])
    const { rows } = await mountHistory()
    expect(rows()).toEqual([
      ['User 12', '1', '1:01:01'],
      ['User 13', '2', '1:00'],
      ['User 11', '3', '0:59']
    ])
  })

  test('has totals', async () => {
    request.mockResolvedValue([entry(11, 3, 50), entry(12, 1, 25)])
    const { headers } = await mountHistory()
    expect(headers()).toEqual(['Name', 'Count (4)', 'Time (1:15)'])
  })

  test('is empty when no one has spoken', async () => {
    const { headers, isLoading, rows } = await mountHistory()
    expect(rows()).toEqual([])
    expect(headers()).toEqual(['Name', 'Count (0)', 'Time (0:00)'])
    expect(isLoading()).toBe(false)
  })

  test('has annotations for the meeting', async () => {
    request.mockResolvedValue([entry(11, 1, 10)])
    const { wrapper } = await mountHistory()
    expect(wrapper.find('tbody').text()).toContain('Note on 11')
  })

  test('is loading until fetched', async () => {
    const { promise, resolve } = Promise.withResolvers<HistoryEntry[]>()
    request.mockReturnValue(promise)
    const { isLoading, rows, wrapper } = await mountHistory()
    expect(isLoading()).toBe(true)
    expect(wrapper.find('table').exists()).toBe(false)
    resolve([entry(11, 1, 10)])
    await flushPromises()
    expect(isLoading()).toBe(false)
    expect(rows()).toHaveLength(1)
  })

  test('stops loading if it could not be fetched', async () => {
    failOnce()
    const { error, isLoading } = await mountHistory()
    expect(isLoading()).toBe(false)
    expect(error()).toBe("Couldn't fetch the speaker history")
  })

  test('keeps what was fetched before, if fetching again fails', async () => {
    request.mockResolvedValueOnce([entry(11, 1, 10)])
    const { wrapper } = await mountHistory()
    wrapper.unmount()
    failOnce()
    const { error, rows } = await mountHistory()
    expect(rows()).toEqual([['User 11', '1', '0:10']])
    expect(error()).toBeUndefined()
  })

  test('shows what was fetched before, while fetching again', async () => {
    request.mockResolvedValueOnce([entry(11, 1, 10)])
    const { wrapper } = await mountHistory()
    wrapper.unmount()

    const { promise, resolve } = Promise.withResolvers<HistoryEntry[]>()
    request.mockReturnValue(promise)
    const { rows } = await mountHistory()
    expect(rows()).toEqual([['User 11', '1', '0:10']])
    resolve([entry(11, 2, 30)])
    await flushPromises()
    expect(rows()).toEqual([['User 11', '2', '0:30']])
  })
})

test('follows the meeting', async () => {
  setSystem(SYSTEM, MAIN_HALL)
  setSystem(OTHER_SYSTEM, ANNEX, { meeting: meeting + 1000 })
  request.mockImplementation(async ({ params }) => [
    entry(params.speaker_system, 1, 10)
  ])
  const { rows, wrapper } = await mountHistory()
  expect(rows()).toEqual([[`User ${SYSTEM}`, '1', '0:10']])
  await wrapper.setProps({ meetingId: meeting + 1000 })
  await flushPromises()
  expect(requests()).toEqual([
    { meeting, speaker_system: SYSTEM },
    { meeting: meeting + 1000, speaker_system: OTHER_SYSTEM }
  ])
  expect(rows()).toEqual([[`User ${OTHER_SYSTEM}`, '1', '0:10']])
  expect(wrapper.text()).not.toContain('Note on')
})

describe('tabs', () => {
  test('are not needed for a single room', async () => {
    setSystem(SYSTEM, MAIN_HALL)
    setSystem(OTHER_SYSTEM, ANNEX, { meeting: meeting + 1000 })
    const { tabs } = await mountHistory()
    expect(tabs()).toEqual([])
    expect(requests()).toEqual([{ meeting, speaker_system: SYSTEM }])
  })

  test('have all rooms together first', async () => {
    setSystem(SYSTEM, MAIN_HALL)
    setSystem(OTHER_SYSTEM, UNKNOWN_ROOM)
    const { tabs } = await mountHistory()
    expect(tabs()).toEqual(['All', '-', 'Main hall'])
    expect(requests()).toEqual([{ meeting, speaker_system: undefined }])
  })

  test('are by room title, with numbers in number order', async () => {
    for (const [i, room] of [ROOM_10, MAIN_HALL, ROOM_2, ANNEX].entries())
      setSystem(SYSTEM + i, room)
    const { tabs } = await mountHistory()
    expect(tabs()).toEqual(['All', 'Annex', 'Main hall', 'room 2', 'Room 10'])
  })

  test('show the history of one room', async () => {
    setSystem(SYSTEM, MAIN_HALL)
    setSystem(OTHER_SYSTEM, ANNEX)
    request.mockImplementation(async ({ params }) =>
      params.speaker_system
        ? [entry(11, 1, 10)]
        : [entry(11, 1, 10), entry(12, 1, 5)]
    )
    const { rows, selectTab } = await mountHistory()
    expect(rows()).toHaveLength(2)
    await selectTab('Annex')
    expect(rows()).toHaveLength(1)
    await selectTab('All')
    expect(rows()).toHaveLength(2)
    expect(requests().map((p) => p.speaker_system)).toEqual([
      undefined,
      OTHER_SYSTEM,
      undefined
    ])
  })
})

test('a tab that failed can be opened again', async () => {
  setSystem(SYSTEM, MAIN_HALL)
  setSystem(OTHER_SYSTEM, ANNEX)
  request.mockResolvedValue([entry(11, 1, 10)])
  const { error, rows, selectTab } = await mountHistory()
  failOnce()
  await selectTab('Annex')
  expect(error()).toBeDefined()
  await selectTab('All')
  expect(error()).toBeUndefined()
  await selectTab('Annex')
  expect(error()).toBeUndefined()
  expect(rows()).toHaveLength(1)
})

test('a failure in a tab that was left does not show in the next', async () => {
  setSystem(SYSTEM, MAIN_HALL)
  setSystem(OTHER_SYSTEM, ANNEX)
  const { error, isLoading, selectTab } = await mountHistory()
  const left = Promise.withResolvers<HistoryEntry[]>()
  request.mockReturnValueOnce(left.promise)
  await selectTab('Annex')
  request.mockReturnValueOnce(new Promise(() => {}))
  await selectTab('Main hall')
  vi.spyOn(console, 'warn').mockImplementationOnce(() => {})
  left.reject(new Error('No response from server'))
  await flushPromises()
  expect(error()).toBeUndefined()
  expect(isLoading()).toBe(true)
})

describe('download', () => {
  const links = (system: number) => [
    ['Speaker history (CSV)', `/api/export-speakers/${system}/csv/`],
    ['Speaker history (JSON)', `/api/export-speakers/${system}/json/`]
  ]

  beforeEach(() => {
    isModerator.value = true
    setSystem(SYSTEM, MAIN_HALL)
    request.mockResolvedValue([entry(11, 1, 10)])
  })

  test('is available to moderators', async () => {
    const { downloadLinks } = await mountHistory()
    expect(await downloadLinks()).toEqual(links(SYSTEM))
  })

  test('is not available to others', async () => {
    isModerator.value = false
    expect((await mountHistory()).download()).toBeUndefined()
  })

  test('is disabled when there is nothing to download', async () => {
    request.mockResolvedValue([])
    expect((await mountHistory()).download()!.props('disabled')).toBe(true)
  })

  test('is by room', async () => {
    setSystem(OTHER_SYSTEM, ANNEX)
    const { download, downloadLinks, selectTab } = await mountHistory()
    expect(download()).toBeUndefined()
    await selectTab('Annex')
    expect(await downloadLinks()).toEqual(links(OTHER_SYSTEM))
  })
})
