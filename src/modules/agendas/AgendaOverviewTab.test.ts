import { mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'

import vuetify from '@/plugins/vuetify'

import { Proposal } from '../proposals/types'
import AgendaOverviewTab from './AgendaOverviewTab.vue'
import { AgendaItem } from './types'

const { documents, states } = vi.hoisted(() => ({
  documents: [] as object[],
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
    // All of them are proposals to change the first paragraph
    countAiProposals: (_ai: number, predicate: (p: Proposal) => boolean) =>
      states.filter((state) => predicate({ state, tags: ['p-1'] } as Proposal))
        .length,
    getAiDocuments: () => documents
  })
}))
vi.mock('./useAgendaItem', () => ({
  default: () => ({ agendaBody: ref(''), canAddProposal: ref(true) })
}))
vi.mock('./useAgendaUnread', () => ({
  default: () => ({
    posts: ref({ total: 0, unread: 0 }),
    proposals: ref({ total: 4, unread: 0 })
  })
}))
vi.mock('./AgendaItemDescription.vue', () => ({
  default: { template: '<h1 />' }
}))
vi.mock('./AISpeakerLists.vue', () => ({ default: { template: '<div />' } }))

beforeEach(() => {
  documents.length = 0
})

function mountTab() {
  // @ts-ignore — vue-tsc cannot resolve mount overloads for script setup components
  return mount(AgendaOverviewTab, {
    props: { agendaItem: { pk: 1, meeting: 1, title: 'Item' } as AgendaItem },
    global: {
      plugins: [vuetify],
      mocks: { $t: (key: string, n?: number) => (n ? `${key} ${n}` : key) },
      stubs: { RouterLink: true }
    }
  })
}

test('proposals are counted by state, approved first and without retracted', () => {
  const wrapper = mountTab()
  expect(wrapper.findAll('.v-chip').map((chip) => chip.text())).toEqual([
    '1 approved',
    '2 published',
    '1 denied'
  ])
})

test('a text document comes before everything else', () => {
  documents.push({
    pk: 1,
    title: 'Bylaws',
    paragraphs: [{ tag: 'p-1' }, { tag: 'p-2' }]
  })
  const wrapper = mountTab()
  const first = wrapper.find('.v-card, h1')
  expect(first.text()).toContain('Bylaws')
  // Denied and retracted ones aren't shown with the paragraph
  expect(first.text()).toContain('agenda.documentProposals 3')
})

test('nothing is said about documents when there are none', () => {
  expect(mountTab().find('.agenda-document').exists()).toBe(false)
})
