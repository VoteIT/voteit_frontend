import { all, sorted } from 'itertools'
import { computed, reactive } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'

import { ProposalState } from '../proposals/types'

import { AgendaFilter } from './types'

export const DEFAULT_FILTER_STATES = [
  ProposalState.Published,
  ProposalState.Voting,
  ProposalState.Approved
]

/**
 * Important to create a new Array when resetting
 */
function getDefaultFilters(): AgendaFilter {
  return {
    order: 'asc',
    states: [...DEFAULT_FILTER_STATES],
    tag: null
  }
}

// Store filters globally
const agendaFilter = reactive(getDefaultFilters())

function setEqual(a: Set<string>, b: Set<string>): boolean {
  return a.size === b.size && all(a, (value) => b.has(value))
}

export default function useAgendaFilter() {
  function clearFilter() {
    Object.assign(agendaFilter, getDefaultFilters())
  }

  function clearTag() {
    agendaFilter.tag = null
  }

  function orderContent<T extends { created: string }>(content: T[]) {
    return sorted(content, (obj) => obj.created, agendaFilter.order === 'desc')
  }

  /**
   * True if agenda filter is not in initial state.
   */
  const isModified = computed(
    () =>
      agendaFilter.order === 'desc' ||
      !!agendaFilter.tag ||
      !setEqual(new Set(agendaFilter.states), new Set(DEFAULT_FILTER_STATES))
  )

  onBeforeRouteLeave(clearTag)
  // The tag follows the user between the tabs of an agenda item
  onBeforeRouteUpdate((to, from) => {
    if (to.params.aid !== from.params.aid) clearTag()
  })

  return {
    agendaFilter,
    isModified,
    clearFilter,
    clearTag,
    stateIncluded(state: ProposalState) {
      return agendaFilter.states.includes(state)
    },
    tagIncluded(tags: string[]) {
      return !agendaFilter.tag || tags.includes(agendaFilter.tag)
    },
    orderContent
  }
}
