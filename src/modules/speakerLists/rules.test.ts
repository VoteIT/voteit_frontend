import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import { Meeting, MeetingRole, MeetingState } from '../meetings/types'

import {
  canActivateList,
  canAddSpeakerSystem,
  canChangeSpeakerList,
  canChangeSpeakerSystem,
  canDeleteSpeakerSystem,
  canEnterList,
  canLeaveList,
  canManageSystem,
  canStartSpeaker,
  canStopSpeaker,
  hasActiveList,
  hasActiveSpeaker,
  isSystemModerator,
  isSystemSpeaker
} from './rules'
import {
  Speaker,
  SpeakerList,
  SpeakerSystem,
  SpeakerSystemRole,
  SpeakerSystemState
} from './types'
import useSpeakerStore from './useSpeakerStore'

type SocketHandler = (msg: { action: string; payload: object }) => void

const { auth, meetings, typeHandlers } = vi.hoisted(() => ({
  auth: { isAnonymous: false, user: { pk: 0 } },
  meetings: new Map<number, Pick<Meeting, 'pk' | 'state'>>(),
  // Content types listening to the socket, by name
  typeHandlers: new Map<string, SocketHandler>()
}))

vi.mock('@/socket', () => ({
  socket: {
    registerTypeHandler: (name: string, handler: SocketHandler) =>
      typeHandlers.set(name, handler)
  }
}))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({ getMeeting: (pk: number) => meetings.get(pk) })
}))
vi.mock('../auth/useAuthStore', () => ({
  default: () => auth
}))

const MEETING = 10
const ROOM = 20
const SYSTEM = 30
const LIST = 40
const OTHER_LIST = 41

const LIST_MODERATOR = 1
const SPEAKER = 2
const DELEGATE = 3
const PARTICIPANT = 4
const NO_ROLES = 5
const MODERATOR = 6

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
addRole('meeting', MEETING, PARTICIPANT, MeetingRole.Participant)
addRole('meeting', MEETING, MODERATOR, MeetingRole.Moderator)

function setMeetingState(state: MeetingState) {
  meetings.set(MEETING, { pk: MEETING, state })
}

function setSystem(values: Partial<SpeakerSystem> = {}) {
  const system = {
    pk: SYSTEM,
    active_list: LIST,
    meeting: MEETING,
    meeting_roles_to_speaker: [MeetingRole.PotentialVoter],
    room: ROOM,
    state: SpeakerSystemState.Active,
    ...values
  } as SpeakerSystem
  receive('speaker_system', system)
  return system
}

function setList(values: Partial<SpeakerList> = {}) {
  const list = {
    pk: LIST,
    is_open: true,
    room: ROOM,
    queue: [],
    ...values
  } as unknown as SpeakerList
  receive('speaker_list', list)
  return list
}

/** Someone speaking on the list, unless other values are given */
function setSpeaker(values: Partial<Speaker> = {}) {
  receive('speaker', {
    // Not the pk of any user
    pk: 100,
    room: ROOM,
    speaker_list: LIST,
    started: '2026-01-01T10:00:00',
    seconds: null,
    user: SPEAKER,
    ...values
  })
}

function logIn(user: number) {
  auth.user = { pk: user }
}

beforeEach(() => {
  setActivePinia(createPinia())
  // Listens to the socket once created
  useSpeakerStore()
  setMeetingState(MeetingState.Ongoing)
  logIn(NO_ROLES)
})

describe('roles', () => {
  test.each([
    ['a list moderator', LIST_MODERATOR, true],
    ['a speaker', SPEAKER, true],
    ['a user with a meeting role that may speak', DELEGATE, true],
    ['a user with another meeting role', PARTICIPANT, false],
    ['a user without roles', NO_ROLES, false]
  ])('isSystemSpeaker: %s', (_, user, expected) => {
    expect(!!isSystemSpeaker(setSystem(), user)).toBe(expected)
  })

  test.each([
    ['a meeting moderator', MODERATOR, true],
    ['a list moderator', LIST_MODERATOR, true],
    ['a speaker', SPEAKER, false],
    ['a user without roles', NO_ROLES, false]
  ])('isSystemModerator: %s', (_, user, expected) => {
    logIn(user)
    expect(!!isSystemModerator(setSystem())).toBe(expected)
  })
})

describe('hasActiveList', () => {
  test('is true for an active system with an active list', () => {
    expect(hasActiveList(setSystem())).toBe(true)
  })

  test('is false without an active list', () => {
    expect(hasActiveList(setSystem({ active_list: null }))).toBe(false)
  })

  test.each([SpeakerSystemState.Inactive, SpeakerSystemState.Archived])(
    'is false when the system is %s',
    (state) => {
      expect(hasActiveList(setSystem({ state }))).toBe(false)
    }
  )

  test('is false when the meeting is closed', () => {
    setMeetingState(MeetingState.Closed)
    expect(hasActiveList(setSystem())).toBe(false)
  })
})

describe('hasActiveSpeaker', () => {
  beforeEach(() => {
    setList()
  })

  test('is true while someone speaks on the active list', () => {
    setSpeaker()
    expect(hasActiveSpeaker(setSystem())).toBe(true)
  })

  test.each([
    ['is queued', { started: null }],
    ['has finished', { seconds: 30 }],
    ['speaks on another list', { speaker_list: OTHER_LIST }]
  ])('is false when the speaker %s', (_, values) => {
    setSpeaker(values)
    expect(hasActiveSpeaker(setSystem())).toBe(false)
  })

  test('is false without an active list', () => {
    setSpeaker()
    expect(hasActiveSpeaker(setSystem({ active_list: null }))).toBe(false)
  })
})

describe('speaker systems', () => {
  const meeting = (state: MeetingState) => ({ pk: MEETING, state }) as Meeting

  test.each([
    ['a meeting moderator', MODERATOR, true],
    ['a list moderator', LIST_MODERATOR, false]
  ])('%s can add, change and delete: %s', (_, user, expected) => {
    logIn(user)
    const system = setSystem({ active_list: null })
    expect(canAddSpeakerSystem(meeting(MeetingState.Ongoing))).toBe(expected)
    expect(canChangeSpeakerSystem(system)).toBe(expected)
    expect(canDeleteSpeakerSystem(system)).toBe(expected)
  })

  test('can not be added, changed or deleted in a closed meeting', () => {
    logIn(MODERATOR)
    setMeetingState(MeetingState.Closed)
    const system = setSystem()
    expect(canAddSpeakerSystem(meeting(MeetingState.Closed))).toBe(false)
    expect(canChangeSpeakerSystem(system)).toBe(false)
    expect(canDeleteSpeakerSystem(system)).toBe(false)
  })

  test('can not be changed or deleted once archived', () => {
    logIn(MODERATOR)
    const system = setSystem({ state: SpeakerSystemState.Archived })
    expect(canChangeSpeakerSystem(system)).toBe(false)
    expect(canDeleteSpeakerSystem(system)).toBe(false)
  })
})

describe('managing lists', () => {
  test.each([
    ['a meeting moderator', MODERATOR, true],
    ['a list moderator', LIST_MODERATOR, true],
    ['a speaker', SPEAKER, false]
  ])('%s: %s', (_, user, expected) => {
    logIn(user)
    expect(canManageSystem(setSystem())).toBe(expected)
    expect(canChangeSpeakerList(setList())).toBe(expected)
  })

  test.each([
    [SpeakerSystemState.Inactive, true],
    [SpeakerSystemState.Archived, false]
  ])('in a system that is %s: %s', (state, expected) => {
    logIn(LIST_MODERATOR)
    expect(canManageSystem(setSystem({ state }))).toBe(expected)
    expect(canChangeSpeakerList(setList())).toBe(expected)
  })

  test('is not possible without a system in the room', () => {
    logIn(LIST_MODERATOR)
    expect(canChangeSpeakerList(setList())).toBe(false)
  })
})

describe('canActivateList', () => {
  beforeEach(() => {
    logIn(LIST_MODERATOR)
    setList()
  })

  test('another list than the active one', () => {
    setSystem()
    expect(canActivateList(setList({ pk: OTHER_LIST }))).toBe(true)
  })

  test('any list when none is active', () => {
    setSystem({ active_list: null })
    expect(canActivateList(setList())).toBe(true)
  })

  test('not the list that is already active', () => {
    setSystem()
    expect(canActivateList(setList())).toBe(false)
  })

  test('not while someone speaks on the active list', () => {
    setSystem()
    setSpeaker()
    expect(canActivateList(setList({ pk: OTHER_LIST }))).toBe(false)
  })

  test('only moderators', () => {
    logIn(SPEAKER)
    setSystem()
    expect(canActivateList(setList({ pk: OTHER_LIST }))).toBe(false)
  })

  test('not without a system in the room', () => {
    expect(canActivateList(setList())).toBe(false)
  })
})

describe('starting and stopping speakers', () => {
  test.each([
    ['a meeting moderator', MODERATOR, true],
    ['a list moderator', LIST_MODERATOR, true],
    ['a speaker', SPEAKER, false]
  ])('%s: %s', (_, user, expected) => {
    logIn(user)
    setSystem()
    expect(canStartSpeaker(setList())).toBe(expected)
    expect(canStopSpeaker(setList())).toBe(expected)
  })

  test('is only possible on the active list', () => {
    logIn(LIST_MODERATOR)
    setSystem({ active_list: OTHER_LIST })
    expect(canStartSpeaker(setList())).toBe(false)
    expect(canStopSpeaker(setList())).toBe(false)
  })

  test('is not possible without a system in the room', () => {
    logIn(LIST_MODERATOR)
    expect(canStartSpeaker(setList())).toBe(false)
    expect(canStopSpeaker(setList())).toBe(false)
  })

  test('an inactive system only allows stopping', () => {
    logIn(LIST_MODERATOR)
    setSystem({ state: SpeakerSystemState.Inactive })
    expect(canStartSpeaker(setList())).toBe(false)
    expect(canStopSpeaker(setList())).toBe(true)
  })

  test('a closed meeting only allows stopping', () => {
    logIn(LIST_MODERATOR)
    setMeetingState(MeetingState.Closed)
    setSystem()
    expect(canStartSpeaker(setList())).toBe(false)
    expect(canStopSpeaker(setList())).toBe(true)
  })
})

describe('canEnterList', () => {
  test.each([
    ['a list moderator', LIST_MODERATOR, true],
    ['a speaker', SPEAKER, true],
    ['a user with a meeting role that may speak', DELEGATE, true],
    ['a user with another meeting role', PARTICIPANT, false]
  ])('%s: %s', (_, user, expected) => {
    logIn(user)
    setSystem()
    expect(canEnterList(setList())).toBe(expected)
  })

  test.each([LIST_MODERATOR, SPEAKER])(
    'not when the list is closed (user %s)',
    (user) => {
      logIn(user)
      setSystem()
      expect(canEnterList(setList({ is_open: false }))).toBe(false)
    }
  )

  test('a list that is not the active one', () => {
    logIn(SPEAKER)
    setSystem({ active_list: OTHER_LIST })
    expect(canEnterList(setList())).toBe(true)
  })

  test('not when the system is inactive', () => {
    logIn(SPEAKER)
    setSystem({ state: SpeakerSystemState.Inactive })
    expect(canEnterList(setList())).toBe(false)
  })

  test('not when the meeting is closed', () => {
    logIn(SPEAKER)
    setMeetingState(MeetingState.Closed)
    setSystem()
    expect(canEnterList(setList())).toBe(false)
  })

  test('not without a system in the room', () => {
    logIn(SPEAKER)
    expect(canEnterList(setList())).toBe(false)
  })
})

describe('canLeaveList', () => {
  beforeEach(() => {
    logIn(SPEAKER)
    setSystem()
  })

  test('not while speaking', () => {
    setSpeaker()
    expect(canLeaveList(setList())).toBe(false)
  })

  test('while someone else speaks', () => {
    setSpeaker({ user: DELEGATE })
    expect(canLeaveList(setList())).toBe(true)
  })

  test('while speaking on another list', () => {
    setSpeaker({ speaker_list: OTHER_LIST })
    expect(canLeaveList(setList())).toBe(true)
  })

  test('while queued', () => {
    setSpeaker({ started: null })
    expect(canLeaveList(setList())).toBe(true)
  })
})
