import { expect, test, vi } from 'vitest'

import { AgendaItem, AgendaState } from '../agendas/types'
import { ContextRoles } from '@/composables/types'
import { Meeting, MeetingRole, MeetingState } from '../meetings/types'

import {
  canAddPoll,
  canChangePoll,
  canChangePollState,
  canDeletePoll,
  meetingAndAiOngoing
} from './rules'
import { Poll, PollState } from './types'

const { agendaItems, mockRegisterTypeHandler, meetings } = vi.hoisted(() => ({
  agendaItems: new Map<number, AgendaItem>(),
  mockRegisterTypeHandler: vi.fn(),
  meetings: new Map<number, Pick<Meeting, 'pk' | 'state'>>()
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
  default: () => ({ isAnonymous: false, user: { pk: USER } })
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
