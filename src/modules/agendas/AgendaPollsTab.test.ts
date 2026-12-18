import { mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'

import vuetify from '@/plugins/vuetify'

import { Poll, PollState } from '../polls/types'
import AgendaPollsTab from './AgendaPollsTab.vue'

const { polls } = vi.hoisted(() => ({ polls: [] as Poll[] }))

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('../meetings/useMeetingId', () => ({ default: vi.fn() }))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({
    getAiPolls: (_ai: number, state: PollState) =>
      polls.filter((p) => p.state === state)
  })
}))
vi.mock('../polls/contentTypes', () => ({
  pollType: {
    sm: {
      // In order of priority
      getPriorityStates: (
        predicate: (s: { state: string }) => boolean = () => true
      ) =>
        [
          'ongoing',
          'upcoming',
          'closed',
          'finished',
          'withheld',
          'private',
          'canceled'
        ]
          .map((state) => ({ state, translate: () => state }))
          .filter(predicate)
    }
  }
}))
vi.mock('../polls/Poll.vue', () => ({
  default: {
    name: 'PollCard',
    props: ['poll'],
    emits: ['transition'],
    template: '<article>{{ poll.title }}</article>'
  }
}))

function setPolls(...states: PollState[]) {
  polls.splice(
    0,
    Infinity,
    ...states.map((state, i) => ({ pk: i + 1, state, title: state }) as Poll)
  )
}

function mountTab() {
  // @ts-ignore — vue-tsc cannot resolve mount overloads for script setup components
  const wrapper = mount(AgendaPollsTab, {
    props: { agendaId: 1 },
    global: { plugins: [vuetify], mocks: { $t: (key: string) => key } }
  })
  const [main, other] = wrapper.findAll('.v-row > *')
  const titles = (column: typeof main) =>
    column.findAll('article').map((e) => e.text())
  return { main, other, titles, wrapper }
}

beforeEach(() => setPolls())

test('ongoing and then closed polls are always shown, the others on demand', async () => {
  setPolls(
    PollState.Private,
    PollState.Withheld,
    PollState.Finished,
    PollState.Upcoming,
    PollState.Closed,
    PollState.Ongoing
  )
  const { main, other, titles } = mountTab()
  expect(titles(main)).toEqual(['ongoing', 'closed', 'finished', 'withheld'])
  expect(main.find('button').exists()).toBe(false)

  expect(titles(other)).toEqual([])
  const groups = other.findAll('button')
  expect(groups).toHaveLength(2)
  await groups[0].trigger('click')
  expect(titles(other)).toEqual(['upcoming'])
})

test('a poll moved from the main column opens its new group', async () => {
  setPolls(PollState.Ongoing, PollState.Canceled)
  const { other, titles, wrapper } = mountTab()
  wrapper
    .findComponent({ name: 'PollCard' })
    .vm.$emit('transition', Promise.resolve(PollState.Canceled))
  await nextTick()
  await nextTick()
  expect(titles(other)).toEqual(['canceled'])
})

test('says so when there are no ongoing or closed polls', () => {
  setPolls(PollState.Private)
  expect(mountTab().main.text()).toBe('agenda.noOpenOrClosedPolls')
})
