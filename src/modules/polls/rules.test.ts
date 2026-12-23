import { beforeEach, describe, expect, test, vi } from 'vitest'

import { AgendaItem, AgendaState } from '../agendas/types'
import { ContextRoles } from '@/composables/types'
import type { ElectoralRegister } from '../meetings/electoralRegisters/types'
import { Meeting, MeetingRole, MeetingState } from '../meetings/types'

import {
  canAddPoll,
  canChangePoll,
  canChangePollState,
  canDeletePoll,
  canVote,
  isPollVoter,
  meetingAndAiOngoing
} from './rules'
import { Poll, PollState } from './types'

const { agendaItems, auth, mockRegisterTypeHandler, meetings, registers } =
  vi.hoisted(() => ({
    agendaItems: new Map<number, AgendaItem>(),
    auth: { isAnonymous: false, user: { pk: 1 } as { pk: number } | null },
    mockRegisterTypeHandler: vi.fn(),
    meetings: new Map<number, Pick<Meeting, 'pk' | 'state'>>(),
    registers: new Map<number, Pick<ElectoralRegister, 'weights'>>()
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
vi.mock('../agendas/useAgendaStore', () => ({
  default: () => ({ getAgendaItem: (pk: number) => agendaItems.get(pk) })
}))
vi.mock('../auth/useAuthStore', () => ({
  default: () => auth
}))
vi.mock('../meetings/electoralRegisters/useERStore', () => ({
  default: () => ({ getRegister: (pk: number) => registers.get(pk) })
}))

const MEETING = 10
const USER = 1

// Roles reach the store the same way they do in the app: over the socket
const socketHandler = mockRegisterTypeHandler.mock.calls.find(
  ([name]) => name === 'roles'
)![1] as (msg: { action: string; payload: ContextRoles }) => void
socketHandler({
  action: 'changed',
  payload: {
    model: 'Meeting',
    pk: MEETING,
    user_pk: USER,
    roles: [MeetingRole.Moderator]
  }
})

function agendaItemIn(
  meetingState: MeetingState | undefined,
  state: AgendaState
) {
  meetings.clear()
  if (meetingState) meetings.set(MEETING, { pk: MEETING, state: meetingState })
  return { pk: 1, meeting: MEETING, state } as AgendaItem
}

test('a poll can be started when both meeting and agenda item are ongoing', () => {
  expect(
    meetingAndAiOngoing(agendaItemIn(MeetingState.Ongoing, AgendaState.Ongoing))
  ).toBe(true)
})

test.each([AgendaState.Private, AgendaState.Upcoming, AgendaState.Closed])(
  'not in an agenda item that is %s',
  (state) => {
    expect(meetingAndAiOngoing(agendaItemIn(MeetingState.Ongoing, state))).toBe(
      false
    )
  }
)

// The agenda item stays ongoing when the meeting goes back to upcoming or closes
test.each([MeetingState.Upcoming, MeetingState.Closed, undefined])(
  'not in an ongoing agenda item when the meeting is %s',
  (meetingState) => {
    expect(
      meetingAndAiOngoing(agendaItemIn(meetingState, AgendaState.Ongoing))
    ).toBe(false)
  }
)

function upcomingPollIn(meetingState: MeetingState, state: AgendaState) {
  const agendaItem = agendaItemIn(meetingState, state)
  agendaItems.set(agendaItem.pk, agendaItem)
  const poll = {
    pk: 1,
    agenda_item: agendaItem.pk,
    meeting: MEETING,
    state: PollState.Upcoming
  } as Poll
  return { agendaItem, poll }
}

test('a moderator can handle polls in an ongoing meeting', () => {
  const { agendaItem, poll } = upcomingPollIn(
    MeetingState.Ongoing,
    AgendaState.Ongoing
  )
  expect(canAddPoll(agendaItem)).toBe(true)
  expect(canChangePoll(poll)).toBe(true)
  expect(canChangePollState(poll)).toBe(true)
  expect(canDeletePoll(poll)).toBe(true)
})

// Agenda items keep their state while the meeting is archiving or deleting
test.each([
  [MeetingState.Archiving, AgendaState.Ongoing],
  [MeetingState.Deleting, AgendaState.Ongoing],
  [MeetingState.Archived, AgendaState.Archived],
  [MeetingState.Ongoing, AgendaState.Archived]
])(
  'but not when the meeting is %s and the agenda item %s',
  (meetingState, aiState) => {
    const { agendaItem, poll } = upcomingPollIn(meetingState, aiState)
    expect(canAddPoll(agendaItem)).toBe(false)
    expect(canChangePoll(poll)).toBe(false)
    expect(canChangePollState(poll)).toBe(false)
    expect(canDeletePoll(poll)).toBe(false)
  }
)

test.each([MeetingState.Archiving, MeetingState.Deleting])(
  'a poll cannot be added to a meeting that is %s',
  (state) => {
    agendaItemIn(state, AgendaState.Ongoing)
    expect(canAddPoll({ pk: MEETING, state } as Meeting)).toBe(false)
  }
)

describe('voters', () => {
  const REGISTER = 5
  const ongoingPoll = {
    pk: 1,
    electoral_register: REGISTER,
    state: PollState.Ongoing
  } as Poll

  beforeEach(() => {
    auth.user = { pk: USER }
    registers.clear()
    registers.set(REGISTER, { weights: [{ user: USER, weight: 1 }] })
  })

  test('those in the electoral register can vote', () => {
    expect(isPollVoter(ongoingPoll)).toBe(true)
    expect(canVote(ongoingPoll)).toBe(true)
  })

  test.each(
    Object.values(PollState).filter((state) => state !== PollState.Ongoing)
  )('but not when the poll is %s', (state) => {
    const poll = { ...ongoingPoll, state }
    expect(isPollVoter(poll)).toBe(true)
    expect(canVote(poll)).toBe(false)
  })

  test('being in another register is not enough', () => {
    registers.set(REGISTER, { weights: [{ user: USER + 1, weight: 1 }] })
    registers.set(REGISTER + 1, { weights: [{ user: USER, weight: 1 }] })
    expect(canVote(ongoingPoll)).toBe(false)
  })

  test('nobody can vote until the register is loaded', () => {
    registers.clear()
    expect(canVote(ongoingPoll)).toBe(false)
  })

  test('nobody can vote without a register', () => {
    expect(canVote({ ...ongoingPoll, electoral_register: undefined })).toBe(
      false
    )
  })

  test('a visitor who is not logged in can not vote', () => {
    auth.user = null
    expect(canVote(ongoingPoll)).toBe(false)
  })
})
