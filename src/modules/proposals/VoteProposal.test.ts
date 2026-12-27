import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'

import type { Proposal } from './types'
import VoteProposal from './VoteProposal.vue'

vi.mock('./ProposalCard.vue', () => ({
  default: {
    template:
      '<div><header><slot name="top" /></header><main v-if="$slots.vote"><slot name="vote" /></main></div>'
  }
}))
vi.mock('./ButtonPlugins.vue', () => ({ default: { template: '<div />' } }))

test('passes its slots on to the proposal card', () => {
  const wrapper = mount(VoteProposal, {
    props: { proposal: { pk: 1 } as Proposal },
    slots: { top: 'Position', vote: 'Controls' }
  })
  expect(wrapper.get('header').text()).toBe('Position')
  expect(wrapper.get('main').text()).toBe('Controls')
})

test('has no vote slot when there is nothing to put in it', () => {
  const wrapper = mount(VoteProposal, {
    props: { proposal: { pk: 1 } as Proposal },
    slots: { top: 'Position' }
  })
  expect(wrapper.find('main').exists()).toBe(false)
})
