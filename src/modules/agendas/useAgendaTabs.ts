import { computed, MaybeRefOrGetter, Ref, toValue, watch } from 'vue'
import { useRouter } from 'vue-router'

import useMeetingStore from '../meetings/useMeetingStore'
import usePollStore from '../polls/usePollStore'
import useProposalStore from '../proposals/useProposalStore'

import { AgendaTab } from './types'
import useAgendaItem from './useAgendaItem'
import { getAgendaItemRoute } from './utils'

/**
 * The tabs an agenda item has, and which one the route is on.
 *
 * @param agendaId The agenda item
 * @param routeTab Tab param from the route, which can be anything
 * @param loading True until the content of the agenda item has arrived
 */
export default function useAgendaTabs(
  agendaId: MaybeRefOrGetter<number>,
  routeTab: MaybeRefOrGetter<string | undefined>,
  loading: Ref<boolean>
) {
  const router = useRouter()
  const { getMeeting } = useMeetingStore()
  const { anyAiPoll } = usePollStore()
  const { anyAiDocument } = useProposalStore()
  const { agendaItem, canAddPoll } = useAgendaItem(agendaId)

  /**
   * A requested tab is kept while loading, since its content may be on the way
   */
  function isAwaited(tab: AgendaTab) {
    return loading.value && toValue(routeTab) === tab
  }

  const tabs = computed<AgendaTab[]>(() => {
    const available: AgendaTab[] = ['overview']
    if (anyAiDocument(toValue(agendaId)) || isAwaited('documents'))
      available.push('documents')
    available.push('proposals')
    if (canAddPoll.value || anyAiPoll(toValue(agendaId)) || isAwaited('polls'))
      available.push('polls')
    return available
  })

  const currentTab = computed(
    () => tabs.value.find((tab) => tab === toValue(routeTab)) ?? 'overview'
  )

  function getTabRoute(tab: AgendaTab) {
    return (
      agendaItem.value &&
      getAgendaItemRoute(
        agendaItem.value,
        getMeeting(agendaItem.value.meeting),
        tab
      )
    )
  }

  async function setTab(tab: AgendaTab) {
    const route = getTabRoute(tab)
    if (route && tab !== currentTab.value) await router.push(route)
  }

  // Keep the address in line with what's shown. After the flush, so that
  // `loading` has caught up with a change of agenda item.
  watch(
    () => !!toValue(routeTab) && toValue(routeTab) !== currentTab.value,
    (isUnavailable) => {
      const route = getTabRoute('overview')
      if (isUnavailable && route) router.replace(route)
    },
    { flush: 'post', immediate: true }
  )

  return { currentTab, getTabRoute, setTab, tabs }
}
