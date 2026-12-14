import { AgendaItem, AgendaState } from '../agendas/types'
import { isAIModerator, isArchivedAI, isFinishedAI } from '../agendas/rules'
import useAgendaStore from '../agendas/useAgendaStore'
import useAuthStore from '../auth/useAuthStore'
import {
  isArchivedMeeting,
  isFinishedMeeting,
  isModerator,
  isOngoingMeeting
} from '../meetings/rules'
import { Meeting } from '../meetings/types'

import { Poll, PollState } from './types'
import useERStore from '../meetings/electoralRegisters/useERStore'

const PERMISSIVE_STATES = [PollState.Private, PollState.Upcoming] // States where moderators can make changes

export function isPollVoter(poll: Poll): boolean {
  const { user } = useAuthStore()
  if (!poll.electoral_register || !user) return false
  const register = useERStore().getRegister(poll.electoral_register)
  if (!register) return false
  return !!register.weights.find((v) => v.user === user?.pk)
}

function isOngoingPoll(poll: Poll): boolean {
  return poll.state === PollState.Ongoing
}

function isPermissiveState(poll: Poll): boolean {
  return PERMISSIVE_STATES.includes(poll.state)
}

function isAgendaItem(context: Meeting | AgendaItem): context is AgendaItem {
  return 'meeting' in context
}

export function canAddPoll(context: Meeting | AgendaItem): boolean {
  // TODO Adding to different contexts needs better architecture
  if (isAgendaItem(context))
    return (
      !isFinishedAI(context) &&
      !isArchivedMeeting(context.meeting) &&
      !!isAIModerator(context)
    )
  // Else meeting
  return (
    !isFinishedMeeting(context) &&
    !isArchivedMeeting(context) &&
    !!isModerator(context)
  )
}

/**
 * Whether the agenda item and its meeting are both ongoing. An agenda item
 * keeps its state when the meeting goes back to upcoming or closes, so
 * checking it alone isn't enough. Says nothing about who the user is.
 */
export function meetingAndAiOngoing(agendaItem: AgendaItem): boolean {
  return (
    agendaItem.state === AgendaState.Ongoing &&
    isOngoingMeeting(agendaItem.meeting)
  )
}

/**
 * Whether the poll's meeting or agenda item is archived. Both are checked,
 * since agenda items keep their state while the meeting is archiving or deleting.
 */
function isPollContextArchived(poll: Poll): boolean {
  const agendaItem = useAgendaStore().getAgendaItem(poll.agenda_item)
  return (
    isArchivedMeeting(poll.meeting) ||
    (!!agendaItem && isArchivedAI(agendaItem))
  )
}

export function canChangePollState(poll: Poll): boolean {
  return !isPollContextArchived(poll) && !!isModerator(poll.meeting)
}

export function canChangePoll(poll: Poll): boolean {
  const agendaItem = useAgendaStore().getAgendaItem(poll.agenda_item)
  if (!agendaItem) return false
  return (
    isPermissiveState(poll) &&
    !isPollContextArchived(poll) &&
    !!isModerator(agendaItem.meeting)
  )
}

export function canDeletePoll(poll: Poll): boolean {
  const agendaItem = useAgendaStore().getAgendaItem(poll.agenda_item)
  if (!agendaItem) return false
  return !isPollContextArchived(poll) && !!isModerator(agendaItem.meeting)
}

export function canVote(poll: Poll): boolean {
  return isOngoingPoll(poll) && isPollVoter(poll)
}
