import { type RouteRecordRaw, RouterView } from 'vue-router'

import Poll from './PollView.vue'
import Polls from './PollsView.vue'
import StartPoll from './StartPollView.vue'

export default {
  path: 'polls',
  component: RouterView,
  children: [
    {
      path: '',
      name: 'polls',
      component: Polls
    },
    {
      path: ':pid(\\d+)/:pslug',
      name: 'poll',
      component: Poll,
      props: (route) => ({ pollId: Number(route.params.pid) })
    },
    {
      path: 'new',
      name: 'pollStart',
      component: StartPoll
    },
    {
      path: 'new/:aid(\\d+)',
      name: 'pollStartAI',
      component: StartPoll
    },
    {
      path: ':state',
      name: 'pollState',
      component: Polls
    }
  ]
} satisfies RouteRecordRaw
