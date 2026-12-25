import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { VBtn, VCard } from 'vuetify/components'

// First: it forms an import cycle with ContentType, which is left half evaluated if entered there
import '@/composables/useContextRoles'
import UserSearch from '@/components/UserSearch.vue'
import type { Dialog } from '@/composables/types'
import vuetify from '@/plugins/vuetify'
import { openDialogEvent } from '@/utils/events'
import { i18n } from '@/utils/locales'
import { ApiError } from '@/utils/restApi'

import { Meeting, MeetingRole, MeetingState } from '../meetings/types'
import type { IUser } from '../organisations/types'

import { speakerAnnotationRegistry } from './registry'
import SpeakerEntry from './SpeakerEntry.vue'
import SpeakerListControls from './SpeakerListControls.vue'
import {
  Speaker,
  SpeakerSystem,
  SpeakerSystemMethod,
  SpeakerSystemRole,
  SpeakerSystemState
} from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { auth, request, typeHandlers } = vi.hoisted(() => ({
  auth: { isAnonymous: false, user: { pk: 0 } },
  request: vi.fn(),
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
vi.mock('@/utils/restApi', async (original) => ({
  ...(await original<object>()),
  default: { request }
}))
vi.mock('../auth/useAuthStore', () => ({ default: () => auth }))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({
    getMeeting: (pk: number) => ({ pk, state: MeetingState.Ongoing }) as Meeting
  })
}))
const { Empty } = vi.hoisted(() => ({ Empty: { render: () => null } }))
vi.mock('@/components/Moment.vue', () => ({ default: Empty }))
vi.mock('@/components/User.vue', () => ({
  default: { props: ['pk'], template: '<span>User {{ pk }}</span>' }
}))
vi.mock('@/components/UserAvatar.vue', () => ({ default: Empty }))
vi.mock('@/components/UserSearch.vue', () => ({
  default: {
    props: ['disabledReason', 'params', 'prepare'],
    emits: ['submit'],
    // The app has an input here, where shortcuts must not trigger
    template: '<input />'
  }
}))

const MEETING = 10
const ROOM = 20
const SYSTEM = 30
const LIST = 40
const OTHER_LIST = 41

const LIST_MODERATOR = 1
const SPEAKER = 2
const DELEGATE = 3
const NO_ROLES = 4
const QUEUED = [11, 12, 13]

enableAutoUnmount(afterEach)

/** Roles and content reach the stores the same way they do in the app: over the socket */
function receive(contentType: string, payload: object) {
  typeHandlers.get(contentType)!({ action: 'changed', payload })
}
function addRole(model: string, pk: number, user_pk: number, role: string) {
  receive('roles', { model, pk, user_pk, roles: [role] })
}
addRole(
  'speaker_system',
  SYSTEM,
  LIST_MODERATOR,
  SpeakerSystemRole.ListModerator
)
addRole('speaker_system', SYSTEM, SPEAKER, SpeakerSystemRole.Speaker)
addRole('meeting', MEETING, DELEGATE, MeetingRole.PotentialVoter)

// Only for this meeting, which the component is told by its prop
speakerAnnotationRegistry.register({
  checkActive: (meeting) => meeting === MEETING,
  *iterAnnotations(_, user) {
    yield { icon: 'mdi-tag', text: `Note on ${user}` }
  }
})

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
    state: SpeakerSystemState.Active,
    ...values
  })
}

/** Speakers don't share pk with their user */
const speakerPk = (user: number) => 100 + user

function setSpeaker(user: number, values: Partial<Speaker> = {}) {
  receive('speaker', {
    pk: speakerPk(user),
    room: ROOM,
    seconds: null,
    speaker_list: LIST,
    started: null,
    user,
    ...values
  })
}

function setQueue(queue: number[]) {
  receive('speaker_list', { pk: LIST, is_open: true, queue, room: ROOM })
  for (const user of queue) setSpeaker(user)
}

function setCurrentSpeaker(user: number) {
  setSpeaker(user, { started: '2026-01-01T10:00:00' })
}

/** Dialogs shown */
const dialogs: Dialog[] = []
openDialogEvent.on((dialog) => dialogs.push(dialog))

/** Requests sent, as [method, url, body] */
const requests = () =>
  request.mock.calls.map(([{ method, url, body }]) =>
    body === undefined ? [method, url] : [method, url, body]
  )
const speakerAction = (user: number, action: string) => [
  'post',
  `speakers/${speakerPk(user)}/${action}/`
]

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  dialogs.length = 0
  request.mockReset()
  request.mockResolvedValue({})
  auth.user = { pk: LIST_MODERATOR }
  setSystem()
  setQueue([])
})

function mountControls(keyBindings: 'all' | 'startStop' = 'all') {
  const wrapper = mount(SpeakerListControls, {
    attachTo: document.body,
    props: { keyBindings, listId: LIST, meetingId: MEETING },
    global: { plugins: [vuetify, i18n] }
  })
  const entries = () => wrapper.findAllComponents(SpeakerEntry)
  function button(
    icon: string,
    parent: Pick<typeof wrapper, 'findAllComponents'> = wrapper
  ) {
    return parent
      .findAllComponents(VBtn)
      .find((b) => b.find(`.mdi-${icon}`).exists())!
  }
  async function click(target: ReturnType<typeof button>) {
    await target.trigger('click')
    await flushPromises()
  }
  return {
    clickButton: (icon: string) => click(button(icon)),
    /** Click a button of someone in the queue */
    clickEntry: (user: number, icon: string) =>
      click(button(icon, entries().find((e) => e.props('user') === user)!)),
    /** The buttons for the list: start, stop and undo */
    enabled: () =>
      ['play', 'stop', 'undo'].filter(
        (icon) => !button(icon).props('disabled')
      ),
    /** The buttons for someone in the queue: start and remove */
    enabledForEntry: (user: number) => {
      const entry = entries().find((e) => e.props('user') === user)!
      return ['play', 'delete'].filter(
        (icon) => !button(icon, entry).props('disabled')
      )
    },
    entries,
    /** Titles and users of each group in the queue */
    groups() {
      const result: [string, number[]][] = []
      for (const el of wrapper.findAll('.v-list-subheader, .v-list-item')) {
        if (el.classes('v-list-subheader')) result.push([el.text(), []])
        else result.at(-1)![1].push(Number(el.text().match(/User (\d+)/)![1]))
      }
      return result
    },
    search: () => wrapper.findComponent(UserSearch),
    wrapper
  }
}

async function press(
  key: string,
  init: KeyboardEventInit = {},
  target: Element = document.body
) {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, key, ...init })
  )
  await flushPromises()
}

describe('queue', () => {
  test('is empty', () => {
    const { entries, wrapper } = mountControls()
    expect(wrapper.text()).toContain('No speakers in queue')
    expect(entries()).toEqual([])
  })

  test('has the order of the list', () => {
    setQueue([13, 11, 12])
    const { groups } = mountControls()
    expect(groups()).toEqual([['Speaker queue', [13, 11, 12]]])
  })

  test('is grouped by safe positions and times spoken', () => {
    setSystem({
      method_name: SpeakerSystemMethod.Priority,
      safe_positions: 1,
      settings: { max_times: 1 }
    })
    setQueue([11, 12, 13])
    // Has spoken twice, but at most one time counts
    for (const pk of [1, 2])
      setSpeaker(13, { pk, started: `2026-01-01T0${pk}:00:00`, seconds: 30 })
    const { groups } = mountControls()
    expect(groups()).toEqual([
      ['Safe positions', [11]],
      ['List 1', [12]],
      ['List 2', [13]]
    ])
  })

  test('highlights only yourself', () => {
    setQueue([11, LIST_MODERATOR])
    const { entries } = mountControls()
    expect(entries().map((e) => e.classes('self'))).toEqual([false, true])
  })

  test('has annotations for the meeting', async () => {
    setQueue([11])
    const { entries, wrapper } = mountControls()
    expect(entries()[0].text()).toContain('Note on 11')
    await wrapper.setProps({ meetingId: MEETING + 1 })
    expect(entries()[0].text()).not.toContain('Note on')
  })
})

describe('current speaker', () => {
  test('is shown with annotations', () => {
    setCurrentSpeaker(11)
    const { wrapper } = mountControls()
    const card = wrapper.findComponent(VCard)
    expect(card.text()).toContain('User 11')
    expect(card.text()).toContain('Note on 11')
  })

  test('is not shown when speaking on another list', () => {
    setSpeaker(11, { started: '2026-01-01T10:00:00', speaker_list: OTHER_LIST })
    const { wrapper } = mountControls()
    expect(wrapper.findComponent(VCard).exists()).toBe(false)
  })
})

describe('buttons', () => {
  test('nothing to do without speakers', () => {
    expect(mountControls().enabled()).toEqual([])
  })

  test('can start when there is a queue', () => {
    setQueue(QUEUED)
    expect(mountControls().enabled()).toEqual(['play'])
  })

  test('can stop and undo while someone speaks', () => {
    setCurrentSpeaker(11)
    expect(mountControls().enabled()).toEqual(['stop', 'undo'])
  })

  test('can go straight to the next speaker', () => {
    setQueue([12])
    setCurrentSpeaker(11)
    expect(mountControls().enabled()).toEqual(['play', 'stop', 'undo'])
  })

  test.each<[string, Partial<SpeakerSystem>]>([
    ['the system is inactive', { state: SpeakerSystemState.Inactive }],
    ['the list is not active', { active_list: OTHER_LIST }]
  ])('can not start when %s', (_, values) => {
    setSystem(values)
    setQueue([11])
    const { enabled, entries } = mountControls()
    expect(enabled()).toEqual([])
    expect(entries()[0].findComponent(VBtn).props('disabled')).toBe(true)
  })

  test('can still stop, undo and remove when the system is inactive', () => {
    setSystem({ state: SpeakerSystemState.Inactive })
    setQueue([12])
    setCurrentSpeaker(11)
    const { enabled, enabledForEntry } = mountControls()
    expect(enabled()).toEqual(['stop', 'undo'])
    expect(enabledForEntry(12)).toEqual(['delete'])
  })

  test('are only for those who manage the system', () => {
    auth.user = { pk: SPEAKER }
    setQueue([12])
    setCurrentSpeaker(11)
    const { enabled, enabledForEntry } = mountControls()
    expect(enabled()).toEqual([])
    expect(enabledForEntry(12)).toEqual([])
  })

  test('start the first in the queue', async () => {
    setQueue([13, 11, 12])
    await mountControls().clickButton('play')
    expect(requests()).toEqual([speakerAction(13, 'start')])
  })

  test.each(['stop', 'undo'])('%s the current speaker', async (action) => {
    setQueue([12])
    setCurrentSpeaker(11)
    await mountControls().clickButton(action)
    expect(requests()).toEqual([speakerAction(11, action)])
  })

  test('start anyone in the queue', async () => {
    setQueue(QUEUED)
    await mountControls().clickEntry(12, 'play')
    expect(requests()).toEqual([speakerAction(12, 'start')])
  })

  test('remove anyone from the queue', async () => {
    setQueue(QUEUED)
    await mountControls().clickEntry(12, 'delete')
    expect(requests()).toEqual([['delete', `speakers/${speakerPk(12)}/`]])
  })

  test('show why it failed', async () => {
    request.mockRejectedValue(
      new ApiError(400, { detail: 'Not now' }, new Headers(), '400')
    )
    setQueue(QUEUED)
    await mountControls().clickButton('play')
    expect(dialogs.map((d) => d.title)).toEqual(['detail: Not now'])
  })
})

describe('keyboard shortcuts', () => {
  test('s starts the first in the queue', async () => {
    setQueue([13, 11])
    mountControls()
    await press('s')
    expect(requests()).toEqual([speakerAction(13, 'start')])
  })

  test.each<[string, string, KeyboardEventInit]>([
    ['stop', 'e', {}],
    ['undo', 'z', { ctrlKey: true }]
  ])('%s the current speaker with %s', async (action, key, init) => {
    setCurrentSpeaker(11)
    mountControls()
    await press(key, init)
    expect(requests()).toEqual([speakerAction(11, action)])
  })

  test('z does nothing without ctrl', async () => {
    setCurrentSpeaker(11)
    mountControls()
    await press('z')
    expect(request).not.toHaveBeenCalled()
  })

  test('numbers start by position in the queue', async () => {
    setQueue([13, 11, 12])
    mountControls()
    await press('2')
    expect(requests()).toEqual([speakerAction(11, 'start')])
  })

  test('numbers beyond the queue do nothing', async () => {
    setQueue([11])
    mountControls()
    await press('2')
    expect(request).not.toHaveBeenCalled()
    expect(dialogs).toEqual([])
  })

  test('numbers can be left for something else', async () => {
    setQueue(QUEUED)
    mountControls('startStop')
    await press('1')
    expect(request).not.toHaveBeenCalled()
    await press('s')
    expect(requests()).toEqual([speakerAction(11, 'start')])
  })

  test('do nothing without speakers', async () => {
    mountControls()
    await press('s')
    await press('e')
    await press('z', { ctrlKey: true })
    expect(request).not.toHaveBeenCalled()
    expect(dialogs).toEqual([])
  })

  test.each(['s', '1'])(
    '%s does nothing when the system is inactive',
    async (key) => {
      setSystem({ state: SpeakerSystemState.Inactive })
      setQueue([11])
      mountControls()
      await press(key)
      expect(request).not.toHaveBeenCalled()
    }
  )

  test('do nothing for those who can not manage the system', async () => {
    auth.user = { pk: SPEAKER }
    setQueue([12])
    setCurrentSpeaker(11)
    mountControls()
    for (const key of ['s', 'e', '1']) await press(key)
    await press('z', { ctrlKey: true })
    expect(request).not.toHaveBeenCalled()
  })

  test('do nothing while typing in the user search', async () => {
    setQueue([12])
    setCurrentSpeaker(11)
    const { search } = mountControls()
    for (const key of ['s', 'e', '1']) await press(key, {}, search().element)
    await press('z', { ctrlKey: true }, search().element)
    expect(request).not.toHaveBeenCalled()
  })
})

describe('adding speakers', () => {
  const user = (pk: number) => ({ pk }) as IUser

  test('searches in the meeting', () => {
    expect(mountControls().search().props('params')).toEqual({
      meeting: MEETING
    })
  })

  test('is only for those who manage the system', () => {
    auth.user = { pk: SPEAKER }
    const { search, wrapper } = mountControls()
    expect(search().exists()).toBe(false)
    expect(wrapper.text()).toContain("You can't manage this list.")
  })

  test('is not possible when the system is inactive', () => {
    setSystem({ state: SpeakerSystemState.Inactive })
    const { search, wrapper } = mountControls()
    expect(search().exists()).toBe(false)
    // They can still manage it in other ways
    expect(wrapper.text()).not.toContain("You can't manage this list.")
  })

  test('adds the picked user to the list', async () => {
    const { search } = mountControls()
    search().vm.$emit('submit', SPEAKER)
    await flushPromises()
    expect(requests()).toEqual([
      ['post', 'speakers/', { speaker_list: LIST, user: SPEAKER }]
    ])
  })

  test('tells why a user can not be added', () => {
    setSystem({ meeting_roles_to_speaker: [MeetingRole.PotentialVoter] })
    setQueue([12])
    setCurrentSpeaker(11)
    const disabledReason = mountControls().search().props('disabledReason')!
    expect(disabledReason(user(11))).toBe('Speaking now')
    expect(disabledReason(user(12))).toBe('Already in speaker queue')
    expect(disabledReason(user(NO_ROLES))).toBe(
      'Not allowed to speak in this room'
    )
    expect(disabledReason(user(SPEAKER))).toBeUndefined()
    expect(disabledReason(user(DELEGATE))).toBeUndefined()
  })

  test('meeting roles only count when the system says so', () => {
    const disabledReason = mountControls().search().props('disabledReason')!
    expect(disabledReason(user(DELEGATE))).toBe(
      'Not allowed to speak in this room'
    )
  })

  describe('fetches roles of the users found', () => {
    const { signal } = new AbortController()
    /** Role requests sent, as [url, context, users] */
    const roleRequests = () =>
      request.mock.calls.map(([{ url, params }]) => [
        url,
        params.context,
        params.user_id_in
      ])

    function mountSearch() {
      const search = mountControls().search()
      return {
        disabledReason: search.props('disabledReason')!,
        prepare: (...pks: number[]) =>
          search.props('prepare')!(pks.map(user), signal)
      }
    }

    beforeEach(() => {
      request.mockResolvedValue([])
    })

    test('in the system, which decides who can be added', async () => {
      const FOUND = 21
      request.mockResolvedValue([
        { user: user(FOUND), assigned: [SpeakerSystemRole.Speaker] }
      ])
      const { disabledReason, prepare } = mountSearch()
      expect(disabledReason(user(FOUND))).toBeDefined()
      await prepare(FOUND, 22)
      expect(roleRequests()).toEqual([
        ['speaker-system-roles/', SYSTEM, '21,22']
      ])
      expect(request.mock.calls[0][0].signal).toBe(signal)
      expect(disabledReason(user(FOUND))).toBeUndefined()
      expect(disabledReason(user(22))).toBeDefined()
    })

    test('and in the meeting, if any of its roles may speak', async () => {
      setSystem({ meeting_roles_to_speaker: [MeetingRole.PotentialVoter] })
      await mountSearch().prepare(21)
      expect(roleRequests()).toEqual([
        ['speaker-system-roles/', SYSTEM, '21'],
        ['meeting-roles/', MEETING, '21']
      ])
    })

    test('but not those already known', async () => {
      const { prepare } = mountSearch()
      await prepare(LIST_MODERATOR) // Yourself
      expect(request).not.toHaveBeenCalled()
      await prepare(21, 22)
      await prepare(22, 23)
      await prepare(21, 23)
      expect(roleRequests().map(([, , users]) => users)).toEqual([
        '21,22',
        '23'
      ])
    })

    test('and tries again if it failed', async () => {
      const { prepare } = mountSearch()
      request.mockRejectedValueOnce(new Error('Aborted'))
      await expect(prepare(21)).rejects.toThrow('Aborted')
      await prepare(21)
      expect(roleRequests()).toHaveLength(2)
    })
  })
})
