import {
  enableAutoUnmount,
  flushPromises,
  mount,
  RouterLinkStub
} from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, MaybeRefOrGetter, shallowReactive, toValue } from 'vue'
import { VBtn, VProgressLinear } from 'vuetify/components'

// First: it forms an import cycle with ContentType, which is left half evaluated if entered there
import '@/composables/useContextRoles'
import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import type { AgendaItem } from '../agendas/types'
import { Meeting, MeetingState } from '../meetings/types'
import type { IMeetingRoom } from '../rooms/types'

import ActiveListBubbleItem from './ActiveListBubbleItem.vue'
import EnterLeaveButton from './EnterLeaveButton.vue'
import SpeakerQueue from './SpeakerQueue.vue'
import {
  SpeakerList,
  SpeakerSystem,
  SpeakerSystemRole,
  SpeakerSystemState
} from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { agendaItems, auth, channel, typeHandlers } = vi.hoisted(() => ({
  agendaItems: new Map<number, AgendaItem>(),
  auth: { isAnonymous: false, user: { pk: 0 } },
  /** Calls to the room channel, in order */
  channel: [] as [action: 'subscribe' | 'leave', room: number][],
  // Content types listening to the socket, by name
  typeHandlers: new Map<string, SocketHandler>()
}))
const rooms = shallowReactive(new Map<number, IMeetingRoom>())

vi.mock('@/socket', () => ({
  socket: {
    onReadyStateChanged: vi.fn(),
    registerTypeHandler: (name: string, handler: SocketHandler) =>
      typeHandlers.set(name, handler)
  }
}))
vi.mock('../agendas/useAgendaStore', () => ({
  default: () => ({ getAgendaItem: (pk: number) => agendaItems.get(pk) })
}))
vi.mock('../auth/useAuthStore', () => ({ default: () => auth }))
vi.mock('../meetings/useMeeting', () => ({
  default: (meetingId: MaybeRefOrGetter<number>) => ({
    meeting: computed(() => ({ title: `Meeting ${toValue(meetingId)}` }))
  })
}))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({
    getMeeting: (pk: number) => ({ pk, state: MeetingState.Ongoing }) as Meeting
  })
}))
vi.mock('../rooms/contentTypes', async () => {
  const { default: ProgressPromise } = await import('@/utils/ProgressPromise')
  return {
    roomChannel: {
      name: 'room',
      onLeave: () => () => {},
      onSubscribe: () => () => {},
      subscribe(room: number) {
        channel.push(['subscribe', room])
        return {
          leave: () => channel.push(['leave', room]),
          promise: new ProgressPromise<void>((resolve) => resolve())
        }
      }
    }
  }
})
vi.mock('../rooms/useRoomStore', () => ({
  default: () => ({ getRoom: (pk: number) => rooms.get(pk) })
}))
vi.mock('@/components/User.vue', () => ({
  default: { props: ['pk'], template: '<span>User {{ pk }}</span>' }
}))
vi.mock('./EnterLeaveButton.vue', () => ({
  default: { props: ['list', 'meetingId'], render: () => null }
}))
vi.mock('./SpeakerQueue.vue', () => ({
  default: { props: ['list'], render: () => null }
}))

const MEETING = 10
const ROOM = 20
const OTHER_ROOM = 21
const SYSTEM = 30
const LIST = 40
const OTHER_LIST = 41
const AGENDA_ITEM = 50

const LIST_MODERATOR = 1
const PARTICIPANT = 2

enableAutoUnmount(afterEach)

/** Roles and content reach the stores the same way they do in the app: over the socket */
function receive(contentType: string, payload: object) {
  typeHandlers.get(contentType)!({ action: 'changed', payload })
}
receive('roles', {
  model: 'speaker_system',
  pk: SYSTEM,
  user_pk: LIST_MODERATOR,
  roles: [SpeakerSystemRole.ListModerator]
})

function setSystem(values: Partial<SpeakerSystem> = {}) {
  const system = {
    pk: SYSTEM,
    active_list: LIST,
    meeting: MEETING,
    meeting_roles_to_speaker: [],
    room: ROOM,
    state: SpeakerSystemState.Active,
    ...values
  } as SpeakerSystem
  receive('speaker_system', system)
  return system
}

function setList(values: Partial<SpeakerList> = {}) {
  receive('speaker_list', {
    pk: LIST,
    agenda_item: AGENDA_ITEM,
    current: null,
    is_open: true,
    queue: [],
    room: ROOM,
    title: 'Budget debate',
    ...values
  })
}

function setRoom(values: Partial<IMeetingRoom> = {}) {
  rooms.set(ROOM, {
    pk: ROOM,
    open: true,
    send_sls: true,
    ...values
  } as IMeetingRoom)
}

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  channel.length = 0
  auth.user = { pk: PARTICIPANT }
  agendaItems.clear()
  agendaItems.set(AGENDA_ITEM, {
    pk: AGENDA_ITEM,
    meeting: MEETING,
    title: 'Budget'
  } as AgendaItem)
  rooms.clear()
  setRoom()
})

async function mountItem(modelValue = true, system = setSystem()) {
  const wrapper = mount(ActiveListBubbleItem, {
    props: { meetingId: MEETING, modelValue, system },
    global: {
      plugins: [vuetify, i18n],
      stubs: { RouterLink: RouterLinkStub }
    }
  })
  await flushPromises()
  const button = (icon: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('icon') === icon)
  return {
    enterLeave: () => wrapper.findComponent(EnterLeaveButton),
    fullscreen: () => button('mdi-television-play'),
    isLoading: () => wrapper.findComponent(VProgressLinear).exists(),
    manage: () => button('mdi-bullhorn'),
    queue: () => wrapper.findComponent(SpeakerQueue),
    title: () => wrapper.find('h3'),
    titleLink: () => wrapper.find('h3').findComponent(RouterLinkStub),
    wrapper
  }
}

describe('room channel', () => {
  test('is only subscribed to while the bubble is open', async () => {
    const { wrapper } = await mountItem(false)
    expect(channel).toEqual([])
    await wrapper.setProps({ modelValue: true })
    expect(channel).toEqual([['subscribe', ROOM]])
    await wrapper.setProps({ modelValue: false })
    expect(channel).toEqual([
      ['subscribe', ROOM],
      ['leave', ROOM]
    ])
  })

  test('is left when the bubble goes away', async () => {
    const { wrapper } = await mountItem()
    wrapper.unmount()
    expect(channel).toEqual([
      ['subscribe', ROOM],
      ['leave', ROOM]
    ])
  })

  test('follows the system', async () => {
    const { wrapper } = await mountItem()
    await wrapper.setProps({ system: setSystem({ room: OTHER_ROOM }) })
    expect(channel).toEqual([
      ['subscribe', ROOM],
      ['leave', ROOM],
      ['subscribe', OTHER_ROOM]
    ])
  })
})

describe('list', () => {
  test('is loading until it arrives', async () => {
    const { enterLeave, isLoading, title } = await mountItem()
    expect(isLoading()).toBe(true)
    expect(enterLeave().exists()).toBe(false)
    setList()
    await flushPromises()
    expect(isLoading()).toBe(false)
    expect(title().text()).toBe('Budget debate')
  })

  test('is the active one', async () => {
    setList()
    setList({ pk: OTHER_LIST, title: 'Next debate' })
    const { enterLeave, queue, title, wrapper } = await mountItem()
    expect(title().text()).toBe('Budget debate')
    expect(queue().props('list').pk).toBe(LIST)
    expect(enterLeave().props('list').pk).toBe(LIST)
    expect(enterLeave().props('meetingId')).toBe(MEETING)

    await wrapper.setProps({ system: setSystem({ active_list: OTHER_LIST }) })
    expect(title().text()).toBe('Next debate')
    expect(queue().props('list').pk).toBe(OTHER_LIST)
    expect(enterLeave().props('list').pk).toBe(OTHER_LIST)
  })

  test.each([
    [true, 'Open'],
    [false, 'Closed']
  ])('tells if it is open: %s', async (is_open, text) => {
    setList({ is_open })
    const state = (await mountItem()).wrapper.find('p')
    expect(state.text()).toBe(text)
    expect(state.classes('text-warning')).toBe(!is_open)
    expect(state.find('.mdi-lock').exists()).toBe(!is_open)
  })

  test('shows who is speaking', async () => {
    setList()
    const { wrapper } = await mountItem()
    expect(wrapper.text()).not.toContain('Now speaking')
    setList({ current: 11 })
    await flushPromises()
    expect(wrapper.text()).toMatch(/Now speaking:\s*User 11/)
  })
})

describe('links', () => {
  beforeEach(() => setList())

  test('the title to the agenda item', async () => {
    const { titleLink } = await mountItem()
    expect(titleLink().props('to')).toEqual({
      name: 'agendaItem',
      params: {
        id: MEETING,
        slug: `meeting-${MEETING}`,
        aid: AGENDA_ITEM,
        aslug: 'budget'
      }
    })
  })

  test('the title has none when the agenda item is not available', async () => {
    agendaItems.clear()
    const { title, titleLink } = await mountItem()
    expect(title().text()).toBe('Budget debate')
    expect(titleLink().exists()).toBe(false)
  })

  test('to the real-time view', async () => {
    const { fullscreen } = await mountItem()
    expect(fullscreen()!.props('to')).toEqual({
      name: 'room:main',
      params: { id: MEETING, roomId: ROOM }
    })
  })

  test.each<[string, () => void]>([
    ['the room is closed', () => setRoom({ open: false })],
    ['it does not show speaker lists', () => setRoom({ send_sls: false })],
    ['the room is not available', () => rooms.clear()]
  ])('not to the real-time view when %s', async (_, setup) => {
    setup()
    expect((await mountItem()).fullscreen()).toBeUndefined()
  })

  test('to manage the list, for list moderators', async () => {
    auth.user = { pk: LIST_MODERATOR }
    const { manage } = await mountItem()
    expect(manage()!.props('to')).toEqual({
      name: 'room:broadcast',
      params: { id: MEETING, roomId: ROOM, aid: AGENDA_ITEM, tab: 'discussion' }
    })
  })

  test('not to manage the list, for others', async () => {
    expect((await mountItem()).manage()).toBeUndefined()
  })

  test.each(['titleLink', 'fullscreen', 'manage'] as const)(
    'close the bubble: %s',
    async (link) => {
      auth.user = { pk: LIST_MODERATOR }
      const item = await mountItem()
      await item[link]()!.trigger('click')
      expect(item.wrapper.emitted('update:modelValue')).toEqual([[false]])
    }
  )
})
