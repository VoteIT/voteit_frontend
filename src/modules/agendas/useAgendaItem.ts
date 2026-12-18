import { computed, MaybeRefOrGetter, toValue } from 'vue'

import { autoEllipsis } from '@/utils'

import useMeetingStore from '../meetings/useMeetingStore'
import { canAddDiscussionPost as _canAddDiscussionPost } from '../discussions/rules'
import {
  canAddPoll as _canAddPoll,
  meetingAndAiOngoing as _meetingAndAiOngoing
} from '../polls/rules'
import usePollStore from '../polls/usePollStore'
import { PollState } from '../polls/types'
import {
  canAddProposal as _canAddProposal,
  canAddDocument as _canAddDocument,
  getProposalBlockReason
} from '../proposals/rules'
import useProposalStore from '../proposals/useProposalStore'
import { isUnresolved } from '../proposals/utils'

import { canChangeAgendaItem as canChange } from './rules'
import useAgendaStore from './useAgendaStore'
import { AgendaItem } from './types'
import useAgendaTags from './useAgendaTags'
import { getAgendaItemRoute } from './utils'

export default function useAgendaItem(agendaId: MaybeRefOrGetter<number>) {
  const { getAgendaItem, getAgendaItems, getAgendaBody, getLastRead } =
    useAgendaStore()
  const { anyAiProposal } = useProposalStore()
  const { getMeeting } = useMeetingStore()

  const _agendaId = computed(() => toValue(agendaId))

  const agendaItem = computed(() => getAgendaItem(_agendaId.value))
  const agendaBody = computed(() => getAgendaBody(_agendaId.value)?.body)
  const pollStore = usePollStore()

  const agendaItemLastRead = computed(
    () => getLastRead(_agendaId.value) ?? new Date(0)
  ) // Default to epoch

  // NEXT / PREVIOUS
  // Get selected agenda tag so that arrow navigation stays within selected tag
  const { aiMatchesTag } = useAgendaTags(
    computed(() =>
      getAgendaItems((ai) => ai.meeting === agendaItem.value?.meeting)
    )
  )
  /**
   * The nearest agenda item in either direction that matches the selected tag.
   * The current one may not match, so its position is taken from the full agenda.
   */
  function getAdjacentAgendaItem(current: AgendaItem, direction: 1 | -1) {
    const agenda = getAgendaItems((ai) => ai.meeting === current.meeting)
    const index = agenda.findIndex((ai) => ai.pk === current.pk)
    const candidates =
      direction === 1
        ? agenda.slice(index + 1)
        : agenda.slice(0, index).reverse()
    return candidates.find(aiMatchesTag)
  }

  const previousAgendaItem = computed(
    () => agendaItem.value && getAdjacentAgendaItem(agendaItem.value, -1)
  )
  const nextAgendaItem = computed(
    () => agendaItem.value && getAdjacentAgendaItem(agendaItem.value, 1)
  )
  // END OF NEXT / PREVIOUS

  const agendaItemRoute = computed(
    () =>
      agendaItem.value &&
      getAgendaItemRoute(agendaItem.value, getMeeting(agendaItem.value.meeting))
  )

  const nextPollTitle = computed(() => {
    if (!agendaItem.value) return ''
    for (let n = 1; true; n++) {
      const addLength = String(n).length + 1 // Add room for space char
      const title = `${autoEllipsis(
        agendaItem.value.title,
        70 - addLength
      )} ${n}`
      if (!pollStore.allPollTitles.includes(title)) return title
    }
  })

  const canChangeAgendaItem = computed(() => {
    if (!agendaItem.value) return false
    return canChange(agendaItem.value)
  })

  const canAddPoll = computed(
    () => agendaItem.value && _canAddPoll(agendaItem.value)
  )

  /**
   * Whether polls can be started here at all. Who may start one is a separate
   * question, checked where the view already knows it.
   */
  const meetingAndAiOngoing = computed(
    () => !!agendaItem.value && _meetingAndAiOngoing(agendaItem.value)
  )

  const canAddProposal = computed(() => {
    if (!agendaItem.value) return false
    return _canAddProposal(agendaItem.value)
  })

  const proposalBlockReason = computed(() => {
    if (!agendaItem.value) return
    return getProposalBlockReason(agendaItem.value)
  })

  const canAddDiscussionPost = computed(() => {
    if (!agendaItem.value) return false
    return _canAddDiscussionPost(agendaItem.value)
  })

  const canAddDocument = computed(() => {
    if (!agendaItem.value) return false
    return _canAddDocument(agendaItem.value)
  })

  const hasOngoingPolls = computed(() =>
    pollStore.anyAiPoll(_agendaId.value, PollState.Ongoing)
  )

  const hasUnresolvedProposals = computed(() =>
    anyAiProposal(_agendaId.value, isUnresolved)
  )

  return {
    agendaItem,
    agendaItemLastRead,
    agendaBody,
    agendaItemRoute,
    canAddDiscussionPost,
    canAddDocument,
    canAddPoll,
    canAddProposal,
    canChangeAgendaItem,
    hasOngoingPolls,
    hasUnresolvedProposals,
    meetingAndAiOngoing,
    nextAgendaItem,
    nextPollTitle,
    previousAgendaItem,
    proposalBlockReason
    // getAgendaItemRoute
  }
}
