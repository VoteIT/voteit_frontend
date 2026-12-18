import { RouterView } from 'vue-router'

import router from '@/router'

import Poll from './PollView.vue'
import Polls from './PollsView.vue'
import StartPoll from './StartPollView.vue'

router.addRoute('MeetingRouterView', {
  path: 'polls',
  component: RouterView,
  children: [
    {
      path: '',
      name: 'polls',
      component: Polls,
      props: (route) => ({ meetingId: Number(route.params.id) })
    },
    {
      path: ':pid(\\d+)/:pslug',
      name: 'poll',
      component: Poll,
      props: (route) => ({
        meetingId: Number(route.params.id),
        pollId: Number(route.params.pid)
      })
    },
    {
      path: 'new',
      name: 'pollStart',
      component: StartPoll,
      props: (route) => ({ meetingId: Number(route.params.id) })
    },
    {
      path: 'new/:aid(\\d+)',
      name: 'pollStartAI',
      component: StartPoll,
      props: (route) => ({
        meetingId: Number(route.params.id),
        agendaId: Number(route.params.aid)
      })
    }
  ]
})
