import { mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'

import vuetify from '@/plugins/vuetify'

import { Proposal } from '../proposals/types'
import AgendaDocumentsTab from './AgendaDocumentsTab.vue'

const { user } = vi.hoisted(() => ({ user: { canAddProposal: true } }))

vi.mock('@/components/WorkflowState.vue', () => ({
  default: { template: '<i />' }
}))
vi.mock('../proposals/contentTypes', () => ({ proposalType: {} }))
vi.mock('../proposals/TextDocuments.vue', () => ({
  default: { template: '<div />' }
}))
vi.mock('../proposals/ProposalSheet.vue', () => ({
  default: {
    props: ['proposal'],
    template: '<article>{{ proposal.prop_id }}</article>'
  }
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({
    getAiProposals: (_ai: number, predicate: (p: Proposal) => boolean) =>
      [
        {
          pk: 1,
          prop_id: 'wording',
          shortname: 'diff_proposal',
          state: 'published'
        },
        {
          pk: 2,
          prop_id: 'ordinary',
          shortname: 'proposal',
          state: 'published'
        },
        {
          pk: 3,
          prop_id: 'retracted',
          shortname: 'proposal',
          state: 'retracted'
        }
      ].filter((p) => predicate(p as Proposal))
  })
}))
vi.mock('./AddProposalButton.vue', () => ({
  default: { template: '<button />' }
}))
vi.mock('./useAgendaItem', () => ({
  default: () => ({ canAddProposal: ref(user.canAddProposal) })
}))

function mountTab() {
  // @ts-ignore — vue-tsc cannot resolve mount overloads for script setup components
  return mount(AgendaDocumentsTab, {
    props: { agendaId: 1 },
    global: { plugins: [vuetify], mocks: { $t: (key: string) => key } }
  })
}

beforeEach(() => {
  user.canAddProposal = true
})

test('ordinary proposals are listed apart from those changing a paragraph', () => {
  const proposals = mountTab().findAll('.other-proposals article')
  expect(proposals.map((p) => p.text())).toEqual(['ordinary'])
})

test('how to propose is only explained to those who can', () => {
  expect(mountTab().text()).toContain('agenda.documentHelp.oneChange')
  user.canAddProposal = false
  expect(mountTab().text()).not.toContain('agenda.documentHelp.oneChange')
})
