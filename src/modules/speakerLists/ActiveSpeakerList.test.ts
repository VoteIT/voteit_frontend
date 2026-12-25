import { enableAutoUnmount, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, MaybeRefOrGetter, nextTick, toValue } from 'vue'

// First: it forms an import cycle with ContentType, which is left half evaluated if entered there
import '@/composables/useContextRoles'
import Moment from '@/components/Moment.vue'
import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import type { AgendaItem } from '../agendas/types'

import ActiveSpeakerList from './ActiveSpeakerList.vue'
import EnterLeaveButton from './EnterLeaveButton.vue'
import { speakerAnnotationRegistry } from './registry'
import SpeakerEntry from './SpeakerEntry.vue'
import {
  Speaker,
  SpeakerList,
  SpeakerSystem,
  SpeakerSystemMethod,
  SpeakerSystemState
} from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { agendaItems, typeHandlers } = vi.hoisted(() => ({
  agendaItems: new Map<number, AgendaItem>(),
  // Content types listening to the socket, by name
  typeHandlers: new Map<string, SocketHandler>()
}))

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
vi.mock('../auth/useAuthStore', () => ({
  default: () => ({ isAnonymous: false, user: { pk: 1 } })
}))
vi.mock('../meetings/useMeeting', () => ({
  default: (meetingId: MaybeRefOrGetter<number>) => ({
    meeting: computed(() => ({ title: `Meeting ${toValue(meetingId)}` }))
  })
}))
const { Empty } = vi.hoisted(() => ({ Empty: { render: () => null } }))
vi.mock('@/components/Moment.vue', () => ({
  default: { props: ['date'], render: () => null }
}))
vi.mock('@/components/User.vue', () => ({
  default: { props: ['pk'], template: '<span>User {{ pk }}</span>' }
}))
vi.mock('@/components/UserAvatar.vue', () => ({ default: Empty }))
vi.mock('./EnterLeaveButton.vue', () => ({
  default: { props: ['list', 'meetingId'], render: () => null }
}))

const MEETING = 10
const ROOM = 20
const OTHER_ROOM = 21
const SYSTEM = 30
const LIST = 40
const OTHER_LIST = 41
const AGENDA_ITEM = 50
const STARTED = '2026-01-01T10:00:00'

enableAutoUnmount(afterEach)

// Only for this meeting, which the component is told by its prop
speakerAnnotationRegistry.register({
  checkActive: (meeting) => meeting === MEETING,
  *iterAnnotations(_, user) {
    yield { icon: 'mdi-tag', text: `Note on ${user}` }
  }
})

/** Content reaches the store the same way it does in the app: over the socket */
function receive(contentType: string, payload: object) {
  typeHandlers.get(contentType)!({ action: 'changed', payload })
}

function setSystem(values: Partial<SpeakerSystem> = {}) {
  receive('speaker_system', {
    pk: SYSTEM,
    active_list: LIST,
    meeting: MEETING,
    meeting_roles_to_speaker: [],
    method_name: SpeakerSystemMethod.Simple,
    room: ROOM,
    safe_positions: 0,
    settings: null,
    show_time: false,
    state: SpeakerSystemState.Active,
    ...values
  })
}

/** Speakers don't share pk with their user */
function setSpeaker(user: number, values: Partial<Speaker> = {}) {
  receive('speaker', {
    pk: 100 + user,
    room: ROOM,
    seconds: null,
    speaker_list: LIST,
    started: null,
    user,
    ...values
  })
}

function setList(values: Partial<SpeakerList> = {}) {
  const list = {
    pk: LIST,
    agenda_item: AGENDA_ITEM,
    is_open: true,
    queue: [],
    room: ROOM,
    title: 'Budget debate',
    ...values
  }
  receive('speaker_list', list)
  for (const user of list.queue) setSpeaker(user, { speaker_list: list.pk })
}

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  agendaItems.clear()
  agendaItems.set(AGENDA_ITEM, {
    pk: AGENDA_ITEM,
    meeting: MEETING,
    title: 'Budget'
  } as AgendaItem)
  setSystem()
})

function mountList(passive = false) {
  const wrapper = mount(ActiveSpeakerList, {
    props: { meetingId: MEETING, passive, roomId: ROOM },
    global: {
      plugins: [vuetify, i18n],
      stubs: { RouterLink: RouterLinkStub }
    }
  })
  const entries = () => wrapper.findAllComponents(SpeakerEntry)
  return {
    enterLeave: () => wrapper.findComponent(EnterLeaveButton),
    entries,
    /** Titles and users of each group */
    groups() {
      const result: [string, number[]][] = []
      for (const el of wrapper.findAll('.v-list p, .v-list-item')) {
        if (el.element.tagName === 'P') result.push([el.text(), []])
        else result.at(-1)![1].push(Number(el.text().match(/User (\d+)/)![1]))
      }
      return result
    },
    heading: () => wrapper.find('h2').text(),
    link: () => wrapper.findComponent(RouterLinkStub),
    timers: () => wrapper.findAllComponents(Moment),
    wrapper
  }
}

describe('without an active list', () => {
  test.each<[string, () => void]>([
    ['no list is active', () => setSystem({ active_list: null })],
    ['the room has no system', () => setSystem({ room: OTHER_ROOM })]
  ])('says so when %s', (_, setup) => {
    setList({ queue: [11] })
    setup()
    const { enterLeave, entries, heading } = mountList()
    expect(heading()).toContain('No active speaker list')
    expect(entries()).toEqual([])
    expect(enterLeave().exists()).toBe(false)
  })
})

describe('heading', () => {
  test('links to the agenda item', () => {
    setList()
    const { heading, link } = mountList()
    expect(heading()).toContain('Budget debate')
    expect(link().text()).toBe('Budget debate')
    expect(link().props('to')).toEqual({
      name: 'agendaItem',
      params: {
        id: MEETING,
        slug: `meeting-${MEETING}`,
        aid: AGENDA_ITEM,
        aslug: 'budget'
      }
    })
  })

  test('has no link when the agenda item is not available', () => {
    agendaItems.clear()
    setList()
    const { heading, link } = mountList()
    expect(heading()).toContain('Budget debate')
    expect(link().exists()).toBe(false)
  })

  test.each([
    [true, 'Open'],
    [false, 'Closed']
  ])('tells if the list is open: %s', (is_open, text) => {
    setList({ is_open })
    const state = mountList().wrapper.find('p')
    expect(state.text()).toContain(text)
    expect(state.classes('text-warning')).toBe(!is_open)
  })
})

describe('entering and leaving', () => {
  test('is for the active list', () => {
    setList({ pk: OTHER_LIST })
    setList()
    const { enterLeave } = mountList()
    expect(enterLeave().props('list').pk).toBe(LIST)
    expect(enterLeave().props('meetingId')).toBe(MEETING)
  })

  test('is not available in passive mode', () => {
    setList()
    expect(mountList(true).enterLeave().exists()).toBe(false)
  })
})

describe('speakers', () => {
  const EMPTY = 'No speakers in queue'

  test('are none', () => {
    setList()
    const { groups, wrapper } = mountList()
    expect(wrapper.text()).toContain(EMPTY)
    expect(groups()).toEqual([])
  })

  test('are in the order of the queue', () => {
    setList({ queue: [13, 11, 12] })
    const { entries, groups, wrapper } = mountList()
    expect(groups()).toEqual([['Speaker queue', [13, 11, 12]]])
    expect(entries().some((e) => e.props('active'))).toBe(false)
    expect(wrapper.text()).not.toContain(EMPTY)
  })

  test('start with the current speaker', () => {
    setList({ queue: [12] })
    setSpeaker(11, { started: STARTED })
    const { entries, groups } = mountList()
    expect(groups()).toEqual([
      ['Now speaking', [11]],
      ['Speaker queue', [12]]
    ])
    expect(entries().map((e) => e.props('active'))).toEqual([true, undefined])
  })

  test('may be only the current one', () => {
    setList()
    setSpeaker(11, { started: STARTED })
    const { groups, wrapper } = mountList()
    expect(groups()).toEqual([['Now speaking', [11]]])
    expect(wrapper.text()).not.toContain(EMPTY)
  })

  test('are grouped by safe positions and times spoken', () => {
    setSystem({
      method_name: SpeakerSystemMethod.Priority,
      safe_positions: 1,
      settings: { max_times: 0 }
    })
    setList({ queue: [11, 12, 13] })
    setSpeaker(13, { pk: 1, started: STARTED, seconds: 30 })
    expect(mountList().groups()).toEqual([
      ['Safe positions', [11]],
      ['List 1', [12]],
      ['List 2', [13]]
    ])
  })

  test('have annotations for the meeting', async () => {
    setList({ queue: [12] })
    setSpeaker(11, { started: STARTED })
    const { entries, wrapper } = mountList()
    expect(entries()[0].text()).toContain('Note on 11')
    expect(entries()[1].text()).toContain('Note on 12')
    await wrapper.setProps({ meetingId: MEETING + 1 })
    expect(wrapper.text()).not.toContain('Note on')
  })

  test('follow the list as it changes', async () => {
    setList({ queue: [11, 12] })
    const { groups, heading } = mountList()
    setSpeaker(11, { started: STARTED })
    await nextTick()
    expect(groups()).toEqual([
      ['Now speaking', [11]],
      ['Speaker queue', [12]]
    ])

    setList({ pk: OTHER_LIST, queue: [13], title: 'Next debate' })
    setSystem({ active_list: OTHER_LIST })
    await nextTick()
    expect(heading()).toContain('Next debate')
    expect(groups()).toEqual([['Speaker queue', [13]]])
  })
})

describe('timer', () => {
  beforeEach(() => {
    setList({ queue: [12] })
    setSpeaker(11, { started: STARTED })
  })

  test('is only on the current speaker', () => {
    setSystem({ show_time: true })
    const { entries, timers } = mountList()
    expect(timers().map((t) => t.props('date'))).toEqual([STARTED])
    expect(entries()[0].findComponent(Moment).exists()).toBe(true)
  })

  test('is hidden unless the system shows time', () => {
    expect(mountList().timers()).toEqual([])
  })
})
