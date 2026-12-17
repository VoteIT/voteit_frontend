import { computed } from 'vue'
import { useRoute } from 'vue-router'

/**
 * The agenda item id from the current route's :aid param
 */
export default function useAgendaId() {
  const route = useRoute()
  return computed(() => Number(route.params.aid))
}
