import { computed, MaybeRefOrGetter, toValue } from 'vue'

import { countMatching } from '@/utils'

import useDiscussionStore from '../discussions/useDiscussionStore'
import useProposalStore from '../proposals/useProposalStore'
import { isCountedProposal } from '../proposals/utils'

import useAgendaItem from './useAgendaItem'

/**
 * How many proposals and discussion posts an agenda item has, and how many of
 * them came after the user last read it.
 */
export default function useAgendaUnread(agendaId: MaybeRefOrGetter<number>) {
  const { getAiDiscussions } = useDiscussionStore()
  const { countAiProposals } = useProposalStore()
  const { agendaItemLastRead } = useAgendaItem(agendaId)

  function isNew({ created }: { created: string }) {
    return new Date(created) > agendaItemLastRead.value
  }

  const proposals = computed(() => ({
    total: countAiProposals(toValue(agendaId), isCountedProposal),
    unread: countAiProposals(
      toValue(agendaId),
      (p) => isCountedProposal(p) && isNew(p)
    )
  }))

  const posts = computed(() => {
    const all = getAiDiscussions(toValue(agendaId))
    return { total: all.length, unread: countMatching(all, isNew) }
  })

  const unreadCount = computed(
    () => proposals.value.unread + posts.value.unread
  )

  return { posts, proposals, unreadCount }
}
