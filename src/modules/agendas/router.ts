import router from '@/router'

import AgendaEditView from './AgendaEditView.vue'
import AgendaItemView from './AgendaItemView.vue'
import { agendaItemRequirement } from './requirements'

router.addRoute('MeetingRouterView', {
  path: 'agenda',
  name: 'agendaEdit',
  component: AgendaEditView,
  props: (route) => ({ meetingId: Number(route.params.id) })
})

router.addRoute('MeetingRouterView', {
  path: 'a/:aid(\\d+)/:aslug/:tab?',
  name: 'agendaItem',
  component: AgendaItemView,
  props: (route) => ({
    meetingId: Number(route.params.id),
    agendaId: Number(route.params.aid),
    tab: (route.params.tab as string) || undefined
  }),
  meta: { load: agendaItemRequirement }
})
