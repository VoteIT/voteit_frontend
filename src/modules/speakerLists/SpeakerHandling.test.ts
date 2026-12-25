import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, createApp, shallowRef } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { VAlert, VBtn, VListItem } from 'vuetify/components'

import type { Dialog } from '@/composables/types'
import vuetify from '@/plugins/vuetify'
import { openDialogEvent } from '@/utils/events'
import { i18n } from '@/utils/locales'
import { ApiError } from '@/utils/restApi'

import type { AgendaItem } from '../agendas/types'
import { Meeting, MeetingRole, MeetingState } from '../meetings/types'
import type { IMeetingRoom } from '../rooms/types'

import SpeakerHandling from './SpeakerHandling.vue'
import SpeakerListControls from './SpeakerListControls.vue'
import SpeakerListTitleModal from './SpeakerListTitleModal.vue'
import {
  Speaker,
  SpeakerList,
  SpeakerSystem,
  SpeakerSystemRole,
  SpeakerSystemState
} from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { auth, closeModal, handleSpeaker, openModal, request, typeHandlers } =
  vi.hoisted(() => ({
    auth: { isAnonymous: false, isAuthenticated: true, user: { pk: 0 } },
    closeModal: vi.fn(),
    handleSpeaker: vi.fn(),
    openModal: vi.fn(),
    request: vi.fn(),
    // Content types listening to the socket, by name
    typeHandlers: new Map<string, SocketHandler>()
  }))

const MEETING = 10
const ROOM = 20
const OTHER_ROOM = 21
const SYSTEM = 30
const LIST = 40
const OTHER_LIST = 41
const AGENDA_ITEM = 50
const OTHER_AGENDA_ITEM = 51
const CURRENT_SPEAKER = 100

const LIST_MODERATOR = 1
const PARTICIPANT = 2

const meetingRoom = shallowRef<Partial<IMeetingRoom>>()
const meetingState = shallowRef(MeetingState.Ongoing)

vi.mock('@/socket', () => ({
  socket: {
    registerTypeHandler: (name: string, handler: SocketHandler) =>
      typeHandlers.set(name, handler)
  }
}))
vi.mock('@/utils/modal', () => ({ openModal }))
vi.mock('@/utils/restApi', async (original) => ({
  ...(await original<object>()),
  default: { request }
}))
vi.mock('../auth/useAuthStore', () => ({ default: () => auth }))
vi.mock('../agendas/useAgendaItem', () => ({
  default: () => ({
    agendaItem: computed(
      () => ({ pk: AGENDA_ITEM, title: 'Budget' }) as AgendaItem
    )
  })
}))
vi.mock('../meetings/useMeeting', () => ({
  default: () => ({
    meetingRoute: computed(() => ({
      name: 'meeting',
      params: { id: MEETING, slug: 'meeting' }
    }))
  })
}))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({
    getMeeting: (pk: number) => ({ pk, state: meetingState.value }) as Meeting
  })
}))
vi.mock('../rooms/useRoom', () => ({
  default: () => ({ handleSpeaker, meetingRoom })
}))
vi.mock('../rooms/useRoomStore', () => ({
  default: () => ({
    filterRooms: (predicate: (room: IMeetingRoom) => boolean) =>
      [
        { pk: ROOM, title: 'Main hall' },
        { pk: OTHER_ROOM, title: 'Annex' }
      ].filter((room) => predicate(room as IMeetingRoom))
  })
}))
vi.mock('./SpeakerListControls.vue', () => ({
  default: { props: ['keyBindings', 'listId', 'meetingId'], render: () => null }
}))
vi.mock('./SpeakerListHistory.vue', () => ({
  default: { render: () => null }
}))

// Missing in happy-dom, but used by v-menu
vi.stubGlobal('visualViewport', new EventTarget())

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
receive('roles', {
  model: 'meeting',
  pk: MEETING,
  user_pk: PARTICIPANT,
  roles: [MeetingRole.Participant]
})

function setSystem(values: Partial<SpeakerSystem> = {}) {
  receive('speaker_system', {
    pk: SYSTEM,
    active_list: null,
    meeting: MEETING,
    meeting_roles_to_speaker: [],
    room: ROOM,
    state: SpeakerSystemState.Active,
    ...values
  })
}

function setList(values: Partial<SpeakerList> = {}) {
  receive('speaker_list', {
    pk: LIST,
    agenda_item: AGENDA_ITEM,
    current: null,
    is_open: true,
    queue: [],
    room: ROOM,
    title: 'Budget',
    ...values
  })
}

function setCurrentSpeaker(values: Partial<Speaker> = {}) {
  receive('speaker', {
    pk: CURRENT_SPEAKER,
    room: ROOM,
    speaker_list: LIST,
    started: '2026-01-01T10:00:00',
    seconds: null,
    user: PARTICIPANT,
    ...values
  })
}

/** Dialogs shown, to answer with resolve */
const dialogs: Dialog[] = []
openDialogEvent.on((dialog) => dialogs.push(dialog))

async function answer(value: boolean) {
  expect(dialogs).toHaveLength(1)
  dialogs[0].resolve(value)
  await flushPromises()
}

/** Requests sent, as [method, url, body] */
const requests = () =>
  request.mock.calls.map(([{ method, url, body }]) =>
    body === undefined ? [method, url] : [method, url, body]
  )

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  dialogs.length = 0
  for (const fn of [closeModal, handleSpeaker, openModal, request])
    fn.mockReset()
  openModal.mockReturnValue(closeModal)
  request.mockResolvedValue({})
  auth.user = { pk: LIST_MODERATOR }
  meetingRoom.value = { pk: ROOM, send_sls: true }
  meetingState.value = MeetingState.Ongoing
})

async function mountView(keyBindings?: 'all' | 'startStop') {
  const component = { render: () => null }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/m/:id/:slug', name: 'meeting', component },
      { path: '/m/:id/:slug/settings/:panel', name: 'controlPanel', component },
      {
        path: '/m/:id/room/:roomId/:aid/:tab',
        name: 'room:broadcast',
        component
      }
    ]
  })
  await router.push(`/m/${MEETING}/room/${ROOM}/${AGENDA_ITEM}/discussion`)
  // The router forgets its route when its last app unmounts, which breaks relative links
  createApp({}).use(router)
  const wrapper = mount(SpeakerHandling, {
    attachTo: document.body,
    props: {
      agendaId: AGENDA_ITEM,
      keyBindings,
      meetingId: MEETING,
      roomId: ROOM
    },
    global: { plugins: [vuetify, i18n, router] }
  })
  await flushPromises()

  const button = (text: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === text)
  const menuItem = (title: string) =>
    wrapper.findAllComponents(VListItem).find((i) => i.props('title') === title)
  async function click(target?: { trigger(event: string): Promise<void> }) {
    await target!.trigger('click')
    await flushPromises()
  }
  return {
    button,
    clickButton: (text: string) => click(button(text)),
    clickItem: (title: string) => click(menuItem(title)),
    controls: () => wrapper.findComponent(SpeakerListControls),
    menuItem,
    /** Open a menu by the icon of its button */
    openMenu: (icon: string) =>
      click(
        wrapper.findAllComponents(VBtn).find((b) => b.props('icon') === icon)
      ),
    async openAddMenu() {
      await wrapper.find('[aria-label="Quick add"]').trigger('click')
      await flushPromises()
    },
    router,
    titles: () =>
      wrapper
        .findAll('h3')
        .map((h) => h.element.firstChild!.textContent!.trim()),
    wrapper
  }
}

const LIST_MENU = 'mdi-dots-vertical'

describe('without a speaker system in the room', () => {
  test('tells that there are no speaker lists', async () => {
    const { button, wrapper } = await mountView()
    expect(wrapper.text()).toContain('No speaker lists')
    // Nor is anyone sent away
    expect(dialogs).toEqual([])
    expect(button('New speaker list')).toBeUndefined()
  })
})

describe('permission', () => {
  test('list moderators can manage lists', async () => {
    setSystem()
    setList()
    const { button, menuItem, openMenu } = await mountView()
    expect(dialogs).toEqual([])
    expect(button('New speaker list')!.props('disabled')).toBe(false)
    expect(button('Activate')).toBeDefined()
    expect(button('Close list')).toBeDefined()
    await openMenu(LIST_MENU)
    for (const title of ['Edit', 'Shuffle list', 'Delete'])
      expect(menuItem(title), title).toBeDefined()
  })

  test('lists can only be deleted when the meeting is closed', async () => {
    meetingState.value = MeetingState.Closed
    setSystem()
    setList()
    const { button, menuItem, openMenu } = await mountView()
    expect(dialogs).toEqual([])
    expect(button('New speaker list')!.props('disabled')).toBe(true)
    expect(button('Activate')).toBeUndefined()
    expect(button('Close list')).toBeUndefined()
    await openMenu(LIST_MENU)
    expect(menuItem('Edit')).toBeUndefined()
    expect(menuItem('Shuffle list')).toBeUndefined()
    expect(menuItem('Delete')).toBeDefined()
  })

  test('others are sent to the meeting', async () => {
    auth.user = { pk: PARTICIPANT }
    setSystem()
    const { router } = await mountView()
    await answer(true)
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe('meeting')
    )
  })

  test('others can neither add lists nor open their menu', async () => {
    auth.user = { pk: PARTICIPANT }
    setSystem()
    setList()
    const { button, wrapper } = await mountView()
    expect(button('New speaker list')!.props('disabled')).toBe(true)
    expect(
      wrapper.findAllComponents(VBtn).some((b) => b.props('icon') === LIST_MENU)
    ).toBe(false)
  })

  test('others can neither activate nor close lists', async () => {
    auth.user = { pk: PARTICIPANT }
    setSystem({ active_list: OTHER_LIST })
    setList()
    setList({ pk: OTHER_LIST, is_open: false })
    const { button, titles } = await mountView()
    expect(titles()).toHaveLength(2)
    const shown = ['Activate', 'Deactivate', 'Open list', 'Close list'].filter(
      button
    )
    expect(shown).toEqual([])
  })
})

describe('lists', () => {
  test('are those of the room and agenda item', async () => {
    setSystem()
    setList({ title: 'Shown' })
    setList({ pk: 42, title: 'Other room', room: OTHER_ROOM })
    setList({ pk: 43, title: 'Other item', agenda_item: OTHER_AGENDA_ITEM })
    const { titles } = await mountView()
    expect(titles()).toEqual(['Shown'])
  })

  test('the active list has controls', async () => {
    setSystem({ active_list: LIST })
    setList()
    const { controls, wrapper } = await mountView('startStop')
    expect(wrapper.text()).toContain('Active speaker list')
    expect(controls().props()).toEqual({
      keyBindings: 'startStop',
      listId: LIST,
      meetingId: MEETING
    })
  })

  test('there are no controls without an active list', async () => {
    setSystem()
    setList()
    const { controls, wrapper } = await mountView()
    expect(wrapper.text()).not.toContain('Active speaker list')
    expect(controls().exists()).toBe(false)
  })

  test('nor when the active list is on another agenda item', async () => {
    setSystem({ active_list: OTHER_LIST })
    setList()
    setList({ pk: OTHER_LIST, agenda_item: OTHER_AGENDA_ITEM })
    const { controls } = await mountView()
    expect(controls().exists()).toBe(false)
  })
})

describe('adding a list', () => {
  const added = (title: string) => [
    'post',
    'speaker-lists/',
    { agenda_item: AGENDA_ITEM, speaker_system: SYSTEM, title }
  ]

  test('is named by the agenda item', async () => {
    setSystem()
    const { clickButton } = await mountView()
    await clickButton('New speaker list')
    expect(requests()).toEqual([added('Budget')])
  })

  test('is numbered when the name is taken', async () => {
    setSystem()
    setList()
    setList({ pk: OTHER_LIST, title: 'Budget - 1' })
    const { clickButton } = await mountView()
    await clickButton('New speaker list')
    expect(requests()).toEqual([added('Budget - 2')])
  })

  test('with a chosen name', async () => {
    setSystem()
    const { clickItem, openAddMenu } = await mountView()
    await openAddMenu()
    await clickItem('Add named list')
    const { component, props } = openModal.mock.calls[0][0]
    expect(component).toBe(SpeakerListTitleModal)
    expect(props.title).toBe('Budget')
    await props.handler({ title: 'My list' })
    expect(requests()).toEqual([added('My list')])
    expect(closeModal).not.toHaveBeenCalled()
    props.onDone()
    expect(closeModal).toHaveBeenCalledOnce()
  })

  test('shows why it failed', async () => {
    request.mockRejectedValue(
      new ApiError(400, { title: ['Too long'] }, new Headers(), '400')
    )
    setSystem()
    const { clickButton } = await mountView()
    await clickButton('New speaker list')
    expect(dialogs.map((d) => d.title)).toEqual(['title: Too long'])
  })
})

describe('opening and closing a list', () => {
  test.each([
    ['Close list', true],
    ['Open list', false]
  ])('%s', async (text, is_open) => {
    setSystem()
    setList({ is_open })
    const { clickButton } = await mountView()
    await clickButton(text)
    expect(requests()).toEqual([
      ['patch', `speaker-lists/${LIST}/`, { is_open: !is_open }]
    ])
  })
})

describe('activating a list', () => {
  const activated = (active_list: number | null) => [
    'patch',
    `speaker-list-systems/${SYSTEM}/`,
    { active_list }
  ]
  const stopped = ['post', `speakers/${CURRENT_SPEAKER}/stop/`]

  test('activates it', async () => {
    setSystem()
    setList()
    const { clickButton } = await mountView()
    await clickButton('Activate')
    expect(dialogs).toEqual([])
    expect(requests()).toEqual([activated(LIST)])
  })

  test('deactivates the active one', async () => {
    setSystem({ active_list: LIST })
    setList()
    const { clickButton } = await mountView()
    await clickButton('Deactivate')
    expect(dialogs).toEqual([])
    expect(requests()).toEqual([activated(null)])
  })

  describe.each([
    ['Activate', OTHER_LIST],
    ['Deactivate', null]
  ])('%s, while someone speaks', (text, active_list) => {
    async function clickWhileSpeaking() {
      setSystem({ active_list: LIST })
      setList()
      setList({ pk: OTHER_LIST, title: 'Other' })
      setCurrentSpeaker()
      const { clickButton } = await mountView()
      await clickButton(text)
      expect(dialogs[0].title).toContain('active speaker on the list "Budget"')
      expect(request).not.toHaveBeenCalled()
    }

    test('stops the speaker first, once confirmed', async () => {
      await clickWhileSpeaking()
      await answer(true)
      expect(requests()).toEqual([stopped, activated(active_list)])
    })

    test('does nothing when declined', async () => {
      await clickWhileSpeaking()
      await answer(false)
      expect(request).not.toHaveBeenCalled()
    })

    test('keeps the active list if the speaker could not be stopped', async () => {
      request.mockRejectedValue(
        new ApiError(404, { detail: 'Not found' }, new Headers(), '404')
      )
      await clickWhileSpeaking()
      await answer(true)
      expect(requests()).toEqual([stopped])
      expect(dialogs).toHaveLength(2)
    })
  })
})

describe('list menu', () => {
  async function openListMenu(values: Partial<SpeakerList> = {}) {
    setSystem()
    setList(values)
    const view = await mountView()
    await view.openMenu(LIST_MENU)
    return view
  }

  test('edits the title', async () => {
    const { clickItem } = await openListMenu()
    await clickItem('Edit')
    const { component, props } = openModal.mock.calls[0][0]
    expect(component).toBe(SpeakerListTitleModal)
    expect(props.title).toBe('Budget')
    await props.handler({ title: 'New title' })
    expect(requests()).toEqual([
      ['patch', `speaker-lists/${LIST}/`, { title: 'New title' }]
    ])
    props.onDone()
    expect(closeModal).toHaveBeenCalledOnce()
  })

  test.each([
    ['Shuffle list', ['post', `speaker-lists/${LIST}/shuffle/`]],
    ['Delete', ['delete', `speaker-lists/${LIST}/`]]
  ])('%s asks for confirmation', async (title, expected) => {
    const { clickItem } = await openListMenu({ queue: [PARTICIPANT] })
    await clickItem(title)
    expect(request).not.toHaveBeenCalled()
    await answer(true)
    expect(requests()).toEqual([expected])
  })

  test.each(['Shuffle list', 'Delete'])(
    '%s does nothing when declined',
    async (title) => {
      const { clickItem } = await openListMenu({ queue: [PARTICIPANT] })
      await clickItem(title)
      await answer(false)
      expect(request).not.toHaveBeenCalled()
    }
  )

  test.each<[string, Partial<SpeakerList>, boolean]>([
    ['with a queue', { queue: [PARTICIPANT] }, false],
    ['with an empty queue', { queue: [] }, true],
    [
      'while someone speaks',
      { queue: [PARTICIPANT], current: LIST_MODERATOR },
      true
    ]
  ])('shuffling a list %s is disabled: %s', async (_, values, disabled) => {
    const { menuItem } = await openListMenu(values)
    expect(menuItem('Shuffle list')!.props('disabled')).toBe(disabled)
  })
})

describe('speaker lists in the real-time view', () => {
  test('can be displayed when they are not', async () => {
    meetingRoom.value = { pk: ROOM, send_sls: false }
    setSystem()
    const { clickButton } = await mountView()
    await clickButton('Display speaker lists')
    expect(handleSpeaker.mock.calls).toEqual([[{ send_sls: true }]])
  })

  test('has no notice when they are displayed', async () => {
    setSystem()
    const { wrapper } = await mountView()
    expect(wrapper.findComponent(VAlert).exists()).toBe(false)
  })
})

describe('warning about other rooms', () => {
  const WARNING = 'mdi-alert'

  test('links to rooms with open lists on the agenda item', async () => {
    setSystem()
    setList({ pk: OTHER_LIST, room: OTHER_ROOM })
    const { menuItem, openMenu, router } = await mountView()
    await openMenu(WARNING)
    expect(menuItem('Main hall')).toBeUndefined()
    expect(router.resolve(menuItem('Annex')!.props('to')!).path).toBe(
      `/m/${MEETING}/room/${OTHER_ROOM}/${AGENDA_ITEM}/discussion`
    )
  })

  test.each<[string, Partial<SpeakerList>]>([
    ['closed', { room: OTHER_ROOM, is_open: false }],
    [
      'on another agenda item',
      { room: OTHER_ROOM, agenda_item: OTHER_AGENDA_ITEM }
    ],
    ['in this room', {}]
  ])('is not shown for lists %s', async (_, values) => {
    setSystem()
    setList({ pk: OTHER_LIST, ...values })
    const { wrapper } = await mountView()
    expect(
      wrapper.findAllComponents(VBtn).some((b) => b.props('icon') === WARNING)
    ).toBe(false)
  })
})
