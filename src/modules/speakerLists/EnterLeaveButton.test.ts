import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { VBtn } from 'vuetify/components'

// First: it forms an import cycle with ContentType, which is left half evaluated if entered there
import '@/composables/useContextRoles'
import type { Dialog } from '@/composables/types'
import vuetify from '@/plugins/vuetify'
import { openDialogEvent } from '@/utils/events'
import { i18n } from '@/utils/locales'
import { ApiError } from '@/utils/restApi'

import { Meeting, MeetingState } from '../meetings/types'

import EnterLeaveButton from './EnterLeaveButton.vue'
import {
  Speaker,
  SpeakerList,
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

// Missing in happy-dom, but used by v-dialog
vi.stubGlobal('visualViewport', new EventTarget())

const MEETING = 10
const OTHER_MEETING = 11
const ROOM = 20
const SYSTEM = 30
const LIST = 40

const SPEAKER = 1
const NO_ROLES = 2
const OTHER_SPEAKER = 3

const ENTER = 'Enter list'
const LEAVE = 'Leave list'
const GENDERS = ['Female', 'Male', 'Non-binary']
const SKIP = "I'm not telling"

enableAutoUnmount(afterEach)

/** Roles and content reach the stores the same way they do in the app: over the socket */
function receive(contentType: string, payload: object) {
  typeHandlers.get(contentType)!({ action: 'changed', payload })
}
receive('roles', {
  model: 'speaker_system',
  pk: SYSTEM,
  user_pk: SPEAKER,
  roles: [SpeakerSystemRole.Speaker]
})

function setSystem(values: Partial<SpeakerSystem> = {}) {
  receive('speaker_system', {
    pk: SYSTEM,
    active_list: LIST,
    meeting: MEETING,
    meeting_roles_to_speaker: [],
    method_name: SpeakerSystemMethod.Simple,
    room: ROOM,
    state: SpeakerSystemState.Active,
    ...values
  })
}

function setList(values: Partial<SpeakerList> = {}) {
  const list = {
    pk: LIST,
    current: null,
    is_open: true,
    queue: [],
    room: ROOM,
    ...values
  } as unknown as SpeakerList
  receive('speaker_list', list)
  return list
}

function setSpeaker(values: Partial<Speaker> = {}) {
  receive('speaker', {
    pk: 100,
    room: ROOM,
    seconds: null,
    speaker_list: LIST,
    started: null,
    user: SPEAKER,
    ...values
  })
}

function setGender(gen?: string, meeting = MEETING) {
  receive('ptags', { meeting, tags: gen ? { gen } : {}, user: SPEAKER })
}

/** Error dialogs shown */
const dialogs: Dialog[] = []
openDialogEvent.on((dialog) => dialogs.push(dialog))

/** Requests sent, as [method, url, body] */
const requests = () =>
  request.mock.calls.map(([{ method, url, body }]) =>
    body === undefined ? [method, url] : [method, url, body]
  )
const ENTERED = ['post', `speaker-lists/${LIST}/enter/`]
const LEFT = ['post', `speaker-lists/${LIST}/leave/`]
const tagged = (gen: string, meeting = MEETING) => [
  'post',
  `ptags/${meeting}/set/`,
  { tags: { gen } }
]

const rejection = (detail: string) =>
  new ApiError(400, { detail }, new Headers(), '400')

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  dialogs.length = 0
  request.mockReset()
  request.mockResolvedValue({})
  auth.user = { pk: SPEAKER }
  // Tags are kept outside of pinia
  setGender()
  setGender(undefined, OTHER_MEETING)
  setSystem()
})

function mountButton(list = setList(), meetingId = MEETING) {
  const wrapper = mount(EnterLeaveButton, {
    attachTo: document.body,
    props: { list, meetingId },
    global: { plugins: [vuetify, i18n] }
  })
  const button = (text: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === text)
  return {
    button,
    /** Text of all buttons, including those in an open dialog */
    buttons: () =>
      wrapper
        .findAllComponents(VBtn)
        .map((b) => b.props('text'))
        .filter(Boolean),
    async click(text: string) {
      await button(text)!.trigger('click')
      await flushPromises()
    },
    wrapper
  }
}

describe('shows', () => {
  test('enter to those who may speak', () => {
    expect(mountButton().buttons()).toEqual([ENTER])
  })

  test('nothing to others', () => {
    auth.user = { pk: NO_ROLES }
    expect(mountButton().buttons()).toEqual([])
  })

  test('nothing when the list is closed', () => {
    expect(mountButton(setList({ is_open: false })).buttons()).toEqual([])
  })

  test.each([true, false])(
    'leave to those in the queue (open: %s)',
    (is_open) => {
      setSpeaker()
      const list = setList({ is_open, queue: [SPEAKER] })
      expect(mountButton(list).buttons()).toEqual([LEAVE])
    }
  )

  test('nothing to the current speaker', () => {
    setSpeaker({ started: '2026-01-01T10:00:00' })
    const list = setList({ current: SPEAKER, queue: [SPEAKER] })
    expect(mountButton(list).buttons()).toEqual([])
  })

  test('enter while someone else speaks', () => {
    setSpeaker({ started: '2026-01-01T10:00:00', user: OTHER_SPEAKER })
    const list = setList({ current: OTHER_SPEAKER })
    expect(mountButton(list).buttons()).toEqual([ENTER])
  })

  test('leave once entered', async () => {
    const { buttons } = mountButton()
    setSpeaker()
    setList({ queue: [SPEAKER] })
    await flushPromises()
    expect(buttons()).toEqual([LEAVE])
  })
})

describe.each([
  [ENTER, [], ENTERED],
  [LEAVE, [SPEAKER], LEFT]
])('%s', (text, queue, expected) => {
  test('sends one request, loading meanwhile', async () => {
    const { promise, resolve } = Promise.withResolvers<object>()
    request.mockReturnValue(promise)
    const { button, click } = mountButton(setList({ queue }))
    expect(button(text)!.props('loading')).toBe(false)
    await click(text)
    expect(requests()).toEqual([expected])
    expect(button(text)!.props('loading')).toBe(true)
    resolve({})
    await flushPromises()
    expect(button(text)!.props('loading')).toBe(false)
  })

  test('shows why it failed, and can be tried again', async () => {
    request.mockRejectedValue(rejection('Not now'))
    const { button, click } = mountButton(setList({ queue }))
    await click(text)
    expect(dialogs.map((d) => d.title)).toEqual(['detail: Not now'])
    expect(button(text)!.props('loading')).toBe(false)
  })
})

describe('when gender decides the order', () => {
  beforeEach(() => {
    setSystem({ method_name: SpeakerSystemMethod.GenderPriority })
  })

  /** Choices shown in the dialog */
  const CHOICES = [...GENDERS, SKIP, 'Cancel']

  test('asks for it before entering', async () => {
    const { buttons, click } = mountButton()
    await click(ENTER)
    expect(request).not.toHaveBeenCalled()
    expect(buttons()).toEqual([ENTER, ...CHOICES])
  })

  test.each([
    ['Female', 'f'],
    ['Male', 'm'],
    ['Non-binary', 'nb']
  ])('saves %s, and then enters', async (text, tag) => {
    const { click } = mountButton()
    await click(ENTER)
    await click(text)
    expect(requests()).toEqual([tagged(tag), ENTERED])
  })

  test('can be skipped', async () => {
    const { click } = mountButton()
    await click(ENTER)
    await click(SKIP)
    expect(requests()).toEqual([ENTERED])
  })

  test('can be cancelled', async () => {
    const { click, wrapper } = mountButton()
    await click(ENTER)
    await click('Cancel')
    expect(request).not.toHaveBeenCalled()
    expect(wrapper.findComponent({ name: 'VDialog' }).props('modelValue')).toBe(
      false
    )
  })

  test('closes the dialog once entered', async () => {
    const { click, wrapper } = mountButton()
    const isOpen = () =>
      wrapper.findComponent({ name: 'VDialog' }).props('modelValue')
    await click(ENTER)
    expect(isOpen()).toBe(true)
    await click('Female')
    expect(isOpen()).toBe(false)
  })

  test('enters even if the gender could not be saved', async () => {
    request.mockRejectedValueOnce(rejection('No tags'))
    const { click } = mountButton()
    await click(ENTER)
    await click('Female')
    expect(requests()).toEqual([tagged('f'), ENTERED])
    expect(dialogs.map((d) => d.title)).toEqual(['detail: No tags'])
  })

  test('does not ask when already known', async () => {
    setGender('nb')
    const { click } = mountButton()
    await click(ENTER)
    expect(requests()).toEqual([ENTERED])
  })

  test('does not ask when leaving', async () => {
    setSpeaker()
    const { click } = mountButton(setList({ queue: [SPEAKER] }))
    await click(LEAVE)
    expect(requests()).toEqual([LEFT])
  })

  test('is by meeting', async () => {
    setGender('f')
    const { click } = mountButton(setList(), OTHER_MEETING)
    await click(ENTER)
    await click('Male')
    expect(requests()).toEqual([tagged('m', OTHER_MEETING), ENTERED])
  })
})
