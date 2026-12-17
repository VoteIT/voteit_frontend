import { computed } from 'vue'
import { useRoute } from 'vue-router'

/**
 * The room id from the current route's :roomId param
 */
export default function useRoomId() {
  const route = useRoute()
  return computed(() => Number(route.params.roomId))
}
