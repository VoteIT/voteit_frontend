import { computed } from 'vue'
import { useRoute } from 'vue-router'

/**
 * The meeting id from the current route's :id param
 */
export default function useMeetingId() {
  const route = useRoute()
  return computed(() => Number(route.params.id))
}
