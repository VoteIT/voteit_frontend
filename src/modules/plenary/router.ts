import router from '@/router'

import { agendaItemRequirement } from '../agendas/requirements'
import { meetingRequirement } from '../meetings/requirements'
import { roomRequirement } from '../rooms/requirements'

import Plenary from './Plenary.vue'
import type { Tab } from './usePlenary'

router.addRoute({
  path: '/cast/:id(\\d+)/:roomId(\\d+)/:aid(\\d+)/:tab?',
  name: 'room:broadcast',
  component: Plenary,
  props: (route) => ({
    meetingId: Number(route.params.id),
    agendaId: Number(route.params.aid),
    roomId: Number(route.params.roomId),
    tab: (route.params.tab || 'decisions') as Tab
  }),
  // Not nested under MeetingRouterView, so it asks for the meeting itself
  meta: { load: [meetingRequirement, roomRequirement, agendaItemRequirement] },
  beforeEnter(to) {
    if (!to.params.tab) {
      return {
        ...to,
        params: {
          ...to.params,
          tab: localStorage.getItem('plenary:viewMode') ?? 'decisions'
        }
      }
    }
  }
})
