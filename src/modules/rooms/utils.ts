import type { RouteLocationNamedRaw } from 'vue-router'

export interface RoomRouteParams {
  id: number
  roomId: number
  aid?: number
  tab?: 'decisions' | 'discussion' | 'split'
}

/**
 * Route to a room's real-time view (room:main) or its plenary view (room:broadcast)
 */
export function getRoomRoute(
  name: 'room:broadcast' | 'room:main',
  params: RoomRouteParams
): RouteLocationNamedRaw {
  return { name, params: { ...params } }
}
