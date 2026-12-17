import { computed, MaybeRefOrGetter, toValue } from 'vue'
import { useI18n } from 'vue-i18n'

import { naturalCompare, orderBy, stripHTML } from '@/utils'
import useAuthStore from '../auth/useAuthStore'
import useElectoralRegister from '../meetings/electoralRegisters/useElectoralRegister'
import type { Proposal } from '../proposals/types'
import useProposalStore from '../proposals/useProposalStore'

import {
  canChangePoll,
  canChangePollState,
  canDeletePoll,
  canVote as _canVote,
  isPollVoter
} from './rules'
import { pollPlugins } from './registry'
import { PollState } from './types'
import usePollStore from './usePollStore'
import { isClearedVote } from './utils'

/**
 * Sort proposals by text, with numbers in number order. Ties keep chronological order.
 */
function sortAlphabetically(proposals: Proposal[]) {
  const compare = naturalCompare()
  return proposals
    .map((proposal) => ({ proposal, text: stripHTML(proposal.body) }))
    .sort(
      (a, b) =>
        compare(a.text, b.text) ||
        a.proposal.created.localeCompare(b.proposal.created)
    )
    .map(({ proposal }) => proposal)
}

export default function usePoll(pollRef: MaybeRefOrGetter<number | undefined>) {
  const { t } = useI18n()
  const { getUserRandomSortValue } = useAuthStore()
  const store = usePollStore()
  const { getProposals } = useProposalStore()

  const poll = computed(() => {
    const pk = toValue(pollRef)
    return typeof pk === 'number' ? store.getPoll(pk) : undefined
  })
  const { electoralRegister, erMethod, erMethodWeighted, totalWeight } =
    useElectoralRegister(computed(() => poll.value?.electoral_register))
  const voteCount = computed(() => {
    if (!poll.value) return {}
    const abstains = poll.value.abstain_count ?? 0
    const votes = poll.value.result?.vote_count ?? 0
    const voted = votes + abstains
    if (electoralRegister.value) {
      const total = totalWeight.value ?? 0
      return {
        abstains,
        percentage: Math.round((voted / total) * 100),
        text: erMethodWeighted.value
          ? t('poll.finalVoteCountWeighted', { abstains, votes, total })
          : t('poll.finalVoteCount', { abstains, votes, total }),
        voted,
        votes,
        total
      }
    }
    return {
      abstains,
      text: t('poll.finalVoteCountNoEr', { abstains, votes }),
      voted,
      votes
    }
  })

  const pollStatus = computed(() => {
    if (!poll.value) return
    return store.getPollStatus(poll.value.pk)
  })
  const nextUnvoted = computed(() => {
    if (!poll.value) return
    const next = store.getNextUnvotedPoll(poll.value.meeting, poll.value)
    if (!next || next.pk === poll.value.pk) return
    return next
  })

  const isFinished = computed(() => poll.value?.state === PollState.Finished)
  const isPrivateOrUpcoming = computed(
    () =>
      poll.value &&
      [PollState.Private, PollState.Upcoming].includes(poll.value.state)
  )
  const isOngoing = computed(() => poll.value?.state === PollState.Ongoing)
  const isWithheld = computed(() => poll.value?.state === PollState.Withheld)
  const userVote = computed(() => poll.value && store.getUserVote(poll.value))
  const userVoteCleared = computed(
    () => !!userVote.value && isClearedVote(userVote.value)
  )

  const canChange = computed(() => poll.value && canChangePoll(poll.value))
  const canChangeState = computed(
    () => !!poll.value && canChangePollState(poll.value)
  )
  const canDelete = computed(() => poll.value && canDeletePoll(poll.value))
  const canVote = computed(() => poll.value && _canVote(poll.value))

  const pollPlugin = computed(
    () => poll.value && pollPlugins.getPlugin(poll.value.method_name)
  )
  const pollHelpText = computed(() => pollPlugin.value?.getHelp(t))
  const pollMethodName = computed(
    () => poll.value && pollPlugins.getName(poll.value.method_name, t)
  )
  const voteComponent = computed(() => pollPlugin.value?.voteComponent)
  const resultComponent = computed(() => pollPlugin.value?.resultComponent)

  const proposals = computed(() => {
    if (!poll.value) return []
    const items = getProposals(poll.value.proposals)
    switch (poll.value.p_ord) {
      case 'a':
        return sortAlphabetically(items)
      case 'r':
        return orderBy(items, (p) => getUserRandomSortValue(p.pk))
      default:
        return orderBy(items, 'created')
    }
  })
  const approved = computed(() => {
    if (!poll.value?.result) return []
    return getProposals(poll.value.result.approved)
  })
  const denied = computed(() => {
    if (!poll.value?.result) return []
    return getProposals(poll.value.result.denied)
  })

  return {
    approved,
    denied,
    electoralRegister,
    erMethod,
    canChange,
    canChangeState,
    canDelete,
    canVote,
    isFinished,
    isPrivateOrUpcoming,
    isOngoing,
    isPollVoter: computed(() => poll.value && isPollVoter(poll.value)),
    isWithheld,
    poll,
    pollHelpText,
    pollMethodName,
    pollPlugin,
    pollStatus,
    proposals,
    nextUnvoted,
    resultComponent,
    userVote,
    userVoteCleared,
    voteComponent,
    voteCount
  }
}
