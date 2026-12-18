import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import { ref } from 'vue'

import vuetify from '@/plugins/vuetify'

import { Proposal } from '../proposals/types'
import AgendaOverviewTab from './AgendaOverviewTab.vue'
import { AgendaItem } from './types'

const { states } = vi.hoisted(() => ({
  states: ['published', 'retracted', 'denied', 'approved', 'published']
}))

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('../meetings/useMeeting', () => ({
  default: () => ({ meeting: ref() })
}))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({ getAiPolls: () => [] })
}))
vi.mock('../polls/Poll.vue', () => ({ default: {} }))
vi.mock('../proposals/contentTypes', () => ({
  proposalType: {
    sm: { getState: (state: string) => ({ translate: () => state }) }
  }
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({
    countAiProposals: (_ai: number, predicate: (p: Proposal) => boolean) =>
      states.filter((state) => predicate({ state } as Proposal)).length
  })
}))
vi.mock('./useAgendaItem', () => ({
  default: () => ({ agendaBody: ref('') })
}))
vi.mock('./useAgendaUnread', () => ({
  default: () => ({
    posts: ref({ total: 0, unread: 0 }),
    proposals: ref({ total: 4, unread: 0 })
  })
}))
vi.mock('./AgendaItemDescription.vue', () => ({
  default: { template: '<div />' }
}))
vi.mock('./AISpeakerLists.vue', () => ({ default: { template: '<div />' } }))

test('proposals are counted by state, approved first and without retracted', () => {
  // @ts-ignore — vue-tsc cannot resolve mount overloads for script setup components
  const wrapper = mount(AgendaOverviewTab, {
    props: { agendaItem: { pk: 1, meeting: 1, title: 'Item' } as AgendaItem },
    global: {
      plugins: [vuetify],
      mocks: { $t: (key: string) => key },
      stubs: { RouterLink: true }
    }
  })
  expect(wrapper.findAll('.v-chip').map((chip) => chip.text())).toEqual([
    '1 approved',
    '2 published',
    '1 denied'
  ])
})
