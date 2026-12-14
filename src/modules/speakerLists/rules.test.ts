import { beforeEach, describe, expect, test, vi } from 'vitest'

import { ContextRoles } from '@/composables/types'
import { Meeting, MeetingRole, MeetingState } from '../meetings/types'

import { canEnterList, isSystemSpeaker } from './rules'
import {
  SpeakerList,
  SpeakerSystem,
  SpeakerSystemRole,
  SpeakerSystemState
} from './types'

const { mockRegisterTypeHandler, meetings, systems } = vi.hoisted(() => ({
  mockRegisterTypeHandler: vi.fn(),
  meetings: new Map<number, Pick<Meeting, 'pk' | 'state'>>(),
  systems: new Map<number, SpeakerSystem>()
}))

vi.mock('@/socket', () => ({
  socket: {
    registerTypeHandler: mockRegisterTypeHandler,
    onReadyStateChanged: vi.fn(),
    receive: vi.fn()
  }
}))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({ getMeeting: (pk: number) => meetings.get(pk) })
}))
vi.mock('./useSpeakerStore', () => ({
  default: () => ({ getRoomSpeakerSystem: (room: number) => systems.get(room) })
}))
vi.mock('../auth/useAuthStore', () => ({
  default: () => ({ isAnonymous: false, user: { pk: LIST_MODERATOR } })
}))

const MEETING = 10
const ROOM = 20
const SYSTEM = 30

const LIST_MODERATOR = 1
const SPEAKER = 2
const DELEGATE = 3
const PARTICIPANT = 4
const NO_ROLES = 5

// Roles reach the store the same way they do in the app: over the socket
const socketHandler = mockRegisterTypeHandler.mock.calls.find(
  ([name]) => name === 'roles'
)![1] as (msg: { action: string; payload: ContextRoles }) => void

function addRole(model: string, pk: number, user_pk: number, role: string) {
  socketHandler({
    action: 'changed',
    payload: { model, pk, user_pk, roles: [role] }
  })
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

const system = {
  pk: SYSTEM,
  meeting: MEETING,
  meeting_roles_to_speaker: [MeetingRole.PotentialVoter],
  room: ROOM,
  state: SpeakerSystemState.Active
} as SpeakerSystem

beforeEach(() => {
  meetings.set(MEETING, { pk: MEETING, state: MeetingState.Ongoing })
  systems.set(ROOM, system)
})

describe('isSystemSpeaker', () => {
  test.each([
    ['a list moderator', LIST_MODERATOR, true],
    ['a speaker', SPEAKER, true],
    ['a user with a meeting role that may speak', DELEGATE, true],
    ['a user with another meeting role', PARTICIPANT, false],
    ['a user without roles', NO_ROLES, false]
  ])('%s', (_, user, expected) => {
    expect(!!isSystemSpeaker(system, user)).toBe(expected)
  })
})

test.each([true, false])(
  'a list moderator can only enter an open list (open: %s)',
  (is_open) => {
    expect(canEnterList({ pk: 1, room: ROOM, is_open } as SpeakerList)).toBe(
      is_open
    )
  }
)
