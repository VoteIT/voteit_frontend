import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import { Proposal, ProposalState } from '../proposals/types'
import ProposalSelect from './ProposalSelect.vue'

vi.mock('../proposals/contentTypes', () => ({ proposalType: {} }))
vi.mock('@/components/WorkflowState.vue', () => ({
  default: defineComponent(() => () => null)
}))
vi.mock('../proposals/ProposalSheet.vue', () => ({
  default: defineComponent({
    props: ['proposal'],
    setup: (props) => () =>
      h('div', { class: 'sheet-stub' }, String(props.proposal.pk))
  })
}))

function prop(pk: number, state: ProposalState) {
  return { pk, state } as Proposal
}

const proposals = [
  prop(1, ProposalState.Published),
  prop(2, ProposalState.Published),
  prop(3, ProposalState.Approved),
  prop(4, ProposalState.Denied)
]

function mountSelect(props: Record<string, unknown> = {}) {
  const wrapper = mount(ProposalSelect, {
    props: {
      dropdownFilter: (p: Proposal) => p.state !== ProposalState.Published,
      dropdownTitle: (selected: number, count: number) =>
        `${selected} of ${count}`,
      modelValue: [],
      proposals,
      'onUpdate:modelValue': (value: number[]) =>
        wrapper.setProps({ modelValue: value }),
      ...props
    },
    global: { plugins: [vuetify, i18n] }
  })
  return wrapper
}

function item(wrapper: ReturnType<typeof mountSelect>, pk: number) {
  return wrapper
    .findAll('.proposal-select')
    .find((w) => w.text() === String(pk))!
}

describe('ProposalSelect', () => {
  test('lists filtered proposals in the dropdown', () => {
    const wrapper = mountSelect()
    const dropdown = wrapper.find('.dropdown-content')
    expect(dropdown.text()).toContain('3')
    expect(dropdown.text()).toContain('4')
    expect(dropdown.text()).not.toContain('1')
    expect(wrapper.text()).toContain('0 of 2')
  })

  test('selects from both lists at once, with the dropdown closed', async () => {
    const wrapper = mountSelect()
    await item(wrapper, 3).trigger('click')
    await item(wrapper, 1).trigger('click')
    expect(wrapper.props('modelValue')).toEqual([3, 1])
    await item(wrapper, 1).trigger('click')
    expect(wrapper.props('modelValue')).toEqual([3])
    expect(wrapper.text()).toContain('1 of 2')
  })

  test('rules check the whole selection', async () => {
    const rule = vi.fn((value: number[]) => value.length >= 2 || 'Too few')
    const wrapper = mountSelect({ rules: [rule] })
    await item(wrapper, 1).trigger('click')
    await item(wrapper, 4).trigger('click')
    await wrapper.vm.$nextTick()
    expect(rule).toHaveBeenLastCalledWith([1, 4])
  })

  test('hides the dropdown when locked without selections in it', async () => {
    const wrapper = mountSelect({ locked: true, modelValue: [1] })
    expect(wrapper.find('.dropdown-content').exists()).toBe(false)
    await wrapper.setProps({ modelValue: [1, 3] })
    expect(wrapper.find('.dropdown-content').exists()).toBe(true)
  })
})
