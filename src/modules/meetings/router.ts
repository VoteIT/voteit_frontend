import router from '@/router'

import { agendaItemRequirement } from '../agendas/requirements'
import AgendaEditView from '../agendas/AgendaEditView.vue'
import AgendaItemView from '../agendas/AgendaItemView.vue'
import polls from '../polls/router'

import ControlPanelView from './ControlPanelView.vue'
import ElectoralRegistersView from './electoralRegisters/ElectoralRegistersView.vue'
import JoinMeeting from './JoinView.vue'
import ParticipantsView from './ParticipantsView.vue'
import StartView from './StartView.vue'
import MeetingView from './MeetingView.vue'
import MinutesView from './MinutesView.vue'
import { electoralRegisterRequirement } from './electoralRegisters/requirements'
import { meetingListRequirement } from './listRequirement'
import { meetingRequirement } from './requirements'

router.addRoute({
  path: '/m/:id(\\d+)/:slug',
  name: 'MeetingRouterView',
  component: MeetingView,
  props: (route) => ({ meetingId: Number(route.params.id) }),
  // Everything below lives inside the meeting, so the meeting and its channel
  // are loaded once here rather than by each of them
  meta: { load: meetingRequirement },
  children: [
    {
      path: '',
      name: 'meeting',
      component: StartView,
      props: (route) => ({ meetingId: Number(route.params.id) })
    },
    {
      path: 'settings',
      name: 'settings',
      component: ControlPanelView,
      props: (route) => ({ meetingId: Number(route.params.id) }),
      children: [
        {
          path: ':panel',
          name: 'controlPanel',
          component: ControlPanelView,
          props: (route) => ({ meetingId: Number(route.params.id) })
        }
      ]
    },
    {
      path: 'agenda',
      name: 'agendaEdit',
      component: AgendaEditView,
      props: (route) => ({ meetingId: Number(route.params.id) })
    },
    {
      path: 'p',
      name: 'participants',
      component: ParticipantsView,
      props: (route) => ({ meetingId: Number(route.params.id) }),
      children: [
        {
          path: ':tabId',
          name: 'participantsTab',
          component: ParticipantsView,
          props: (route) => ({ meetingId: Number(route.params.id) })
        }
      ]
    },
    {
      path: 'er',
      name: 'electoralRegisters',
      component: ElectoralRegistersView,
      props: (route) => ({ meetingId: Number(route.params.id) }),
      meta: { load: electoralRegisterRequirement }
    },
    {
      path: 'minutes',
      name: 'meetingMinutes',
      component: MinutesView,
      props: (route) => ({ meetingId: Number(route.params.id) })
    },
    polls,
    {
      path: 'a/:aid(\\d+)/:aslug',
      name: 'agendaItem',
      component: AgendaItemView,
      props: (route) => ({
        meetingId: Number(route.params.id),
        agendaId: Number(route.params.aid)
      }),
      meta: { load: agendaItemRequirement }
    }
  ]
})

// Join has url outside meeting, so users don't need meeting roles to visit this view.
router.addRoute({
  component: JoinMeeting,
  name: 'meeting:join',
  path: '/join/:id(\\d+)/:slug',
  props: (route) => ({ meetingId: Number(route.params.id) }),
  // The meeting list is what tells the join view which meeting this is - the
  // user has no role here, so the meeting channel is out of reach. Signed out
  // it says so and offers a login, which is where `meetingRequirement` sends
  // anyone without a role.
  meta: { anonymous: true, load: meetingListRequirement }
})
