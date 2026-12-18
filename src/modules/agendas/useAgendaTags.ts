import { computed, MaybeRefOrGetter, shallowReactive, toValue } from 'vue'

import { AgendaItem } from './types'

// Map meeting id to selected tag
const selectedTags = shallowReactive(new Map<number, string>())

export default function useAgendaTags(
  agendaItems: MaybeRefOrGetter<AgendaItem[]>
) {
  const agendaTags = computed(() => [
    ...new Set(toValue(agendaItems).flatMap((ai) => ai.tags))
  ])
  const meetingId = computed(() => toValue(agendaItems)[0]?.meeting)
  const selectedAgendaTag = computed({
    get() {
      if (typeof meetingId.value === 'undefined') return
      return selectedTags.get(meetingId.value)
    },
    set(value) {
      if (!meetingId.value) return
      if (value) selectedTags.set(meetingId.value, value)
      else selectedTags.delete(meetingId.value)
    }
  })

  function aiMatchesTag(ai: AgendaItem) {
    return !selectedAgendaTag.value || ai.tags.includes(selectedAgendaTag.value)
  }

  return {
    agendaTags,
    selectedAgendaTag,
    aiMatchesTag
  }
}
