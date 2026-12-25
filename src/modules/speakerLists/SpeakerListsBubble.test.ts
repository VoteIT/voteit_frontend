import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { shallowReactive } from 'vue'
import { VBtn, VListItem } from 'vuetify/components'

// First: it forms an import cycle with ContentType, which is left half evaluated if entered there
import '@/composables/useContextRoles'
import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import { Meeting, MeetingState } from '../meetings/types'
import type { IMeetingRoom } from '../rooms/types'

import ActiveListBubbleItem from './ActiveListBubbleItem.vue'
import SpeakerListsBubble from './SpeakerListsBubble.vue'
import { SpeakerSystem, SpeakerSystemState } from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { typeHandlers } = vi.hoisted(() => ({
  // Content types listening to the socket, by name
  typeHandlers: new Map<string, SocketHandler>()
}))
const rooms = shallowReactive(new Map<number, Pick<IMeetingRoom, 'title'>>())

vi.mock('@/socket', () => ({
  socket: {
    onReadyStateChanged: vi.fn(),
    registerTypeHandler: (name: string, handler: SocketHandler) =>
      typeHandlers.set(name, handler)
  }
}))
vi.mock('../auth/useAuthStore', () => ({
  default: () => ({ isAnonymous: false, user: { pk: 1 } })
}))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({
    getMeeting: (pk: number) => ({ pk, state: MeetingState.Ongoing }) as Meeting
  })
}))
vi.mock('../rooms/useRoomStore', () => ({
  default: () => ({ getRoom: (pk: number) => rooms.get(pk) })
}))
vi.mock('./ActiveListBubbleItem.vue', () => ({
  default: {
    props: ['meetingId', 'modelValue', 'system'],
    emits: ['update:modelValue'],
    render: () => null
  }
}))

// Missing in happy-dom, but used by v-menu
vi.stubGlobal('visualViewport', new EventTarget())

const MEETING = 10
const OTHER_MEETING = 11
const MAIN_HALL = 20
const ANNEX = 21
const LOBBY = 22

const CHOOSE = 'Choose speaker list to follow'

enableAutoUnmount(afterEach)

/** A system with an active list in the room, unless other values are given */
function setSystem(room: number, values: Partial<SpeakerSystem> = {}) {
  typeHandlers.get('speaker_system')!({
    action: 'changed',
    payload: {
      pk: 100 + room,
      active_list: 200 + room,
      meeting: MEETING,
      room,
      state: SpeakerSystemState.Active,
      ...values
    }
  })
}

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  localStorage.clear()
  rooms.clear()
  rooms.set(MAIN_HALL, { title: 'Main hall' })
  rooms.set(ANNEX, { title: 'Annex' })
  rooms.set(LOBBY, { title: 'Lobby' })
})

function mountBubble(meetingId = MEETING) {
  const wrapper = mount(SpeakerListsBubble, {
    attachTo: document.body,
    props: { meetingId, modelValue: true },
    global: { plugins: [vuetify, i18n] }
  })
  const item = () => wrapper.findComponent(ActiveListBubbleItem)
  const choices = () => wrapper.findAllComponents(VListItem)
  const switcher = () =>
    wrapper
      .findAllComponents(VBtn)
      .find((b) => b.props('icon') === 'mdi-swap-horizontal')
  return {
    /** Rooms to choose from, in the bubble or in the open menu */
    choices: () => choices().map((c) => c.props('title')),
    async choose(title: string) {
      await choices()
        .find((c) => c.props('title') === title)!
        .trigger('click')
      await flushPromises()
    },
    current: () =>
      choices()
        .filter((c) => c.props('active'))
        .map((c) => c.props('title')),
    item,
    async openSwitcher() {
      await switcher()!.trigger('click')
      await flushPromises()
    },
    /** Room of the list shown */
    shownRoom: () =>
      item().exists() ? item().props('system').room : undefined,
    subtitle: () => wrapper.find('h2 + p').text(),
    switcher,
    title: () => wrapper.find('h2').text(),
    wrapper
  }
}

describe('with one active list', () => {
  beforeEach(() => setSystem(MAIN_HALL))

  test('shows it', () => {
    const { choices, item, shownRoom, subtitle, switcher, title } =
      mountBubble()
    expect(title()).toBe('Speaker list')
    expect(subtitle()).toBe('Main hall')
    expect(shownRoom()).toBe(MAIN_HALL)
    expect(item().props('meetingId')).toBe(MEETING)
    expect(choices()).toEqual([])
    expect(switcher()).toBeUndefined()
  })

  test('passes on the open state', async () => {
    const { item, wrapper } = mountBubble()
    expect(item().props('modelValue')).toBe(true)
    await wrapper.setProps({ modelValue: false })
    expect(item().props('modelValue')).toBe(false)
    item().vm.$emit('update:modelValue', true)
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]])
  })

  test.each<[string, Partial<SpeakerSystem>]>([
    ['without an active list', { active_list: null }],
    ['that are inactive', { state: SpeakerSystemState.Inactive }],
    ['in other meetings', { meeting: OTHER_MEETING }]
  ])('leaves out systems %s', (_, values) => {
    setSystem(ANNEX, values)
    const { shownRoom, switcher } = mountBubble()
    expect(shownRoom()).toBe(MAIN_HALL)
    expect(switcher()).toBeUndefined()
  })
})

describe('with several active lists', () => {
  beforeEach(() => {
    for (const room of [MAIN_HALL, LOBBY, ANNEX]) setSystem(room)
  })

  test('lets you choose room, by title', () => {
    const { choices, shownRoom, subtitle, switcher, title } = mountBubble()
    expect(title()).toBe('Speaker lists')
    expect(subtitle()).toBe(CHOOSE)
    expect(choices()).toEqual(['Annex', 'Lobby', 'Main hall'])
    expect(shownRoom()).toBeUndefined()
    expect(switcher()).toBeUndefined()
  })

  test('has rooms with numbers in number order, ignoring case', () => {
    rooms.set(MAIN_HALL, { title: 'Room 10' })
    rooms.set(ANNEX, { title: 'room 2' })
    rooms.set(LOBBY, { title: 'Room 1' })
    expect(mountBubble().choices()).toEqual(['Room 1', 'room 2', 'Room 10'])
  })

  test('shows the chosen one', async () => {
    const { choices, choose, shownRoom, subtitle } = mountBubble()
    await choose('Lobby')
    expect(shownRoom()).toBe(LOBBY)
    expect(subtitle()).toBe('Lobby')
    expect(choices()).toEqual([])
  })

  test('lets you switch', async () => {
    const { choices, choose, current, openSwitcher, shownRoom } = mountBubble()
    await choose('Lobby')
    await openSwitcher()
    expect(choices()).toEqual(['Annex', 'Lobby', 'Main hall'])
    expect(current()).toEqual(['Lobby'])
    await choose('Annex')
    expect(shownRoom()).toBe(ANNEX)
  })

  test('remembers the choice', async () => {
    const { choose, wrapper } = mountBubble()
    await choose('Lobby')
    wrapper.unmount()
    expect(mountBubble().shownRoom()).toBe(LOBBY)
  })

  test('remembers it by meeting', async () => {
    const OTHER_ROOMS = [30, 31]
    for (const room of OTHER_ROOMS) {
      rooms.set(room, { title: `Room ${room}` })
      setSystem(room, { meeting: OTHER_MEETING })
    }
    const { choices, choose, shownRoom, wrapper } = mountBubble()
    await choose('Lobby')
    await wrapper.setProps({ meetingId: OTHER_MEETING })
    expect(shownRoom()).toBeUndefined()
    expect(choices()).toEqual(['Room 30', 'Room 31'])
    await choose('Room 31')
    expect(shownRoom()).toBe(31)
    await wrapper.setProps({ meetingId: MEETING })
    expect(shownRoom()).toBe(LOBBY)
  })

  test('lets you choose again when the chosen list ends', async () => {
    const { choices, choose, shownRoom, subtitle } = mountBubble()
    await choose('Lobby')
    setSystem(LOBBY, { active_list: null })
    await flushPromises()
    expect(shownRoom()).toBeUndefined()
    expect(subtitle()).toBe(CHOOSE)
    expect(choices()).toEqual(['Annex', 'Main hall'])
  })

  test('shows the last one left, whatever was chosen', async () => {
    const { choose, shownRoom } = mountBubble()
    await choose('Lobby')
    for (const room of [LOBBY, ANNEX]) setSystem(room, { active_list: null })
    await flushPromises()
    expect(shownRoom()).toBe(MAIN_HALL)
  })
})
