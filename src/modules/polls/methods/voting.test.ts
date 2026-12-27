import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { VListItem, VRating } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import type { Proposal } from '@/modules/proposals/types'
import { i18n } from '@/utils/locales'

import { pollPlugins } from '../registry'
import type { Poll } from '../types'
import './index'

const { FlagStub, getProposal } = vi.hoisted(() => ({
  FlagStub: {
    props: ['proposals', 'warn'],
    emits: ['selected'],
    template: '<div class="flag-selector" />'
  },
  getProposal: (pk: number) => ({ pk }) as Proposal
}))
vi.mock('@/modules/reactions/FlagVoteSelector.vue', () => ({
  default: FlagStub
}))
vi.mock('@/modules/proposals/VoteProposal.vue', () => ({
  default: {
    props: ['proposal'],
    template:
      '<div class="proposal" :data-pk="proposal.pk"><slot name="top" /><slot name="vote" /></div>'
  }
}))
vi.mock('@/modules/proposals/useProposalStore', () => ({
  default: () => ({ getProposals: (pks: number[]) => pks.map(getProposal) })
}))

interface Options {
  disabled?: boolean
  modelValue?: object
  proposals?: number[]
  settings?: object | null
}

/** Mounts the vote component that's registered for the poll method */
function mountVoting(
  method: string,
  { proposals = [1, 2, 3], settings = null, ...props }: Options = {}
) {
  const wrapper = mount(pollPlugins.getPlugin(method)!.voteComponent as any, {
    props: {
      poll: { pk: 1, method_name: method, proposals, settings } as Poll,
      proposals: proposals.map(getProposal),
      ...props
    },
    global: { plugins: [vuetify, i18n] }
  })
  const proposal = (pk: number) => wrapper.get(`[data-pk="${pk}"]`)
  return {
    /** Click a proposal's button, by position */
    click: (pk: number, button = 0) =>
      proposal(pk).findAll('button')[button].trigger('click'),
    proposal,
    async selectFlagged(pks: number[]) {
      wrapper.getComponent(FlagStub).vm.$emit('selected', pks)
      await nextTick()
    },
    updates: () => wrapper.emitted('update:modelValue') ?? [],
    vote: () => wrapper.emitted('update:modelValue')?.at(-1)?.[0],
    wrapper
  }
}

describe('Simple', () => {
  const [YES, NO, ABSTAIN] = [0, 1, 2]
  const method = 'combined_simple'

  test('is valid once every proposal is answered', async () => {
    const { click, vote } = mountVoting(method)
    await click(1, YES)
    await click(2, NO)
    expect(vote()).toBeUndefined()
    await click(3, ABSTAIN)
    expect(vote()).toEqual({ yes: [1], no: [2], abstain: [3] })
    await click(2, YES)
    expect(vote()).toEqual({ yes: [1, 2], abstain: [3] })
  })

  test('can not abstain in a single proposal', () => {
    const { proposal } = mountVoting(method, { proposals: [1] })
    expect(proposal(1).findAll('button')).toHaveLength(2)
  })

  test('starts from an earlier vote', async () => {
    const { click, proposal, vote } = mountVoting(method, {
      modelValue: { yes: [1], no: [2], abstain: [3] }
    })
    const chosen = (pk: number) =>
      proposal(pk)
        .findAll('button')
        .map((b) => b.classes().includes('v-btn--variant-elevated'))
    expect(chosen(1)).toEqual([true, false, false])
    expect(chosen(2)).toEqual([false, true, false])
    expect(chosen(3)).toEqual([false, false, true])
    await click(1, NO)
    expect(vote()).toEqual({ no: [1, 2], abstain: [3] })
  })

  test('flagged proposals are approved and the rest denied', async () => {
    const { selectFlagged, vote } = mountVoting(method)
    await selectFlagged([2])
    expect(vote()).toEqual({ yes: [2], no: [1, 3] })
  })
})

describe('Majority', () => {
  test('votes for the last picked proposal', async () => {
    const { click, vote } = mountVoting('majority', { proposals: [1, 2] })
    await click(1)
    expect(vote()).toEqual({ choice: 1 })
    await click(2)
    expect(vote()).toEqual({ choice: 2 })
  })

  test('starts from an earlier vote', () => {
    const { proposal } = mountVoting('majority', {
      modelValue: { choice: 2 },
      proposals: [1, 2]
    })
    const elevated = (pk: number) =>
      proposal(pk).get('button').classes().includes('v-btn--variant-elevated')
    expect(elevated(1)).toBe(false)
    expect(elevated(2)).toBe(true)
  })
})

describe.each(['schulze', 'repeated_schulze'])('%s', (method) => {
  const settings = { stars: 5, deny_proposal: false }

  async function rate(
    { wrapper }: ReturnType<typeof mountVoting>,
    index: number,
    grade: number
  ) {
    wrapper
      .findAllComponents(VRating)
      [index].vm.$emit('update:modelValue', grade)
    await nextTick()
  }

  test('grades every proposal, and is invalid without any grade', async () => {
    const voting = mountVoting(method, { settings })
    await rate(voting, 1, 4)
    expect(voting.vote()).toEqual({
      ranking: [
        [1, 0],
        [2, 4],
        [3, 0]
      ]
    })
    await rate(voting, 1, 0)
    expect(voting.updates()).toHaveLength(2)
    expect(voting.vote()).toBeUndefined()
  })

  test('grades deny as proposal 0', async () => {
    const voting = mountVoting(method, {
      proposals: [1, 2],
      settings: { ...settings, deny_proposal: true }
    })
    await rate(voting, 2, 3) // After the proposals
    expect(voting.vote()).toEqual({
      ranking: [
        [0, 3],
        [1, 0],
        [2, 0]
      ]
    })
  })

  test('starts from an earlier vote', async () => {
    const voting = mountVoting(method, {
      modelValue: {
        ranking: [
          [1, 5],
          [2, 0],
          [3, 2]
        ]
      },
      settings
    })
    expect(
      voting.wrapper
        .findAllComponents(VRating)
        .map((r) => Number(r.props('modelValue')))
    ).toEqual([5, 0, 2])
    await rate(voting, 1, 1)
    expect(voting.vote()).toEqual({
      ranking: [
        [1, 5],
        [2, 1],
        [3, 2]
      ]
    })
  })

  test('flagged proposals get the highest grade', async () => {
    const { selectFlagged, vote } = mountVoting(method, {
      settings: { ...settings, stars: 7 }
    })
    await selectFlagged([1, 3])
    expect(vote()).toEqual({
      ranking: [
        [1, 7],
        [2, 0],
        [3, 7]
      ]
    })
  })
})

describe.each([
  ['scottish_stv', { winners: 2, allow_random: true }],
  ['irv', { allow_random: true }],
  ['repeated_irv', { winners: 2, allow_random: true, min: 1, max: 0 }]
])('%s', (method, settings) => {
  test('ranks in the order picked, closing gaps', async () => {
    const { click, proposal, vote } = mountVoting(method, { settings })
    await click(3)
    await click(1)
    await click(2)
    expect(vote()).toEqual({ ranking: [3, 1, 2] })
    expect(proposal(2).get('button').text()).toBe('Selected as 3')

    await click(3)
    expect(vote()).toEqual({ ranking: [1, 2] })
    expect(proposal(1).get('button').text()).toBe('Selected as 1')
    expect(proposal(2).get('button').text()).toBe('Selected as 2')
  })

  test('is invalid when nothing is ranked', async () => {
    const { click, updates, vote } = mountVoting(method, { settings })
    await click(1)
    await click(1)
    expect(updates()).toHaveLength(2)
    expect(vote()).toBeUndefined()
  })

  test('continues from an earlier vote, leaving it untouched', async () => {
    const modelValue = { ranking: [2, 1] }
    const { click, vote } = mountVoting(method, { modelValue, settings })
    await click(3)
    expect(vote()).toEqual({ ranking: [2, 1, 3] })
    expect(modelValue).toEqual({ ranking: [2, 1] })
  })

  test('has no dropdown until a proposal is ranked', async () => {
    const { click, proposal } = mountVoting(method, { settings })
    expect(proposal(2).findAll('button')).toHaveLength(1)
    await click(1)
    expect(proposal(2).findAll('button')).toHaveLength(2)
  })

  test.each([
    [1, [2, 3, 1]],
    [2, [3, 2, 1]]
  ])('can be selected as taken position %i', async (position, ranking) => {
    const modelValue = { ranking: [3, 1] }
    const { click, proposal, vote, wrapper } = mountVoting(method, {
      modelValue,
      settings
    })
    expect(proposal(2).get('button').text()).toBe('Select as 3')
    await click(2, 1)
    const items = wrapper.findAllComponents(VListItem)
    expect(items.map((item) => item.props('title'))).toEqual([
      'Select as 1',
      'Select as 2'
    ])
    await items[position - 1].trigger('click')
    expect(vote()).toEqual({ ranking })
    expect(proposal(2).get('button').text()).toBe(`Selected as ${position}`)
    expect(modelValue).toEqual({ ranking: [3, 1] })
  })

  test.each([
    ['Select as 1', [1, 3, 2]],
    ['Select as 3', [3, 2, 1]]
  ])('menu of a ranked proposal: %s', async (title, ranking) => {
    const { click, vote, wrapper } = mountVoting(method, {
      modelValue: { ranking: [3, 1, 2] },
      settings
    })
    await click(1, 1)
    const items = wrapper.findAllComponents(VListItem)
    expect(items.map((item) => item.props('title'))).toEqual([
      'Select as 1',
      'Select as 3'
    ])
    await items.find((item) => item.props('title') === title)!.trigger('click')
    expect(vote()).toEqual({ ranking })
  })

  test('has no dropdown on the only ranked proposal', async () => {
    const { click, proposal } = mountVoting(method, { settings })
    await click(1)
    expect(proposal(1).findAll('button')).toHaveLength(1)
    await click(2)
    expect(proposal(1).findAll('button')).toHaveLength(2)
  })

  test('offers sorting the ballot by ranking, when the order differs', async () => {
    const { click, updates, wrapper } = mountVoting(method, { settings })
    const order = () =>
      wrapper.findAll('.proposal').map((p) => Number(p.attributes('data-pk')))
    const sortButton = () =>
      wrapper.findAll('button').find((b) => b.text() === 'Sort by ranking')

    expect(sortButton()).toBeUndefined()
    await click(1)
    expect(sortButton()).toBeUndefined()
    await click(3)
    expect(order()).toEqual([1, 2, 3])

    await sortButton()!.trigger('click')
    expect(order()).toEqual([1, 3, 2])
    expect(sortButton()).toBeUndefined()
    expect(updates()).toHaveLength(2) // Sorting doesn't change the vote

    await click(1) // Clears, leaving 3 as first
    expect(order()).toEqual([1, 3, 2])
    await sortButton()!.trigger('click')
    expect(order()).toEqual([3, 1, 2])
    await click(3)
    expect(sortButton()).toBeUndefined()
  })

  test('shows an earlier vote in ranked order when disabled', () => {
    const { wrapper } = mountVoting(method, {
      disabled: true,
      modelValue: { ranking: [3, 1] },
      settings
    })
    expect(
      wrapper.findAll('.proposal').map((p) => p.attributes('data-pk'))
    ).toEqual(['3', '1'])
  })
})

test('repeated IRV is valid only within its range', async () => {
  const { click, vote } = mountVoting('repeated_irv', {
    proposals: [1, 2, 3, 4],
    settings: { min: 2, max: 3 }
  })
  await click(1)
  expect(vote()).toBeUndefined()
  await click(2)
  expect(vote()).toEqual({ ranking: [1, 2] })
  await click(3)
  await click(4)
  expect(vote()).toBeUndefined()
  await click(1)
  expect(vote()).toEqual({ ranking: [2, 3, 4] })
})

describe('Approval', () => {
  const method = 'dutt'
  const toggle = (
    { proposal }: ReturnType<typeof mountVoting>,
    pk: number,
    value: boolean
  ) => proposal(pk).get('input').setValue(value)

  test('is valid only within its range', async () => {
    const voting = mountVoting(method, { settings: { min: 1, max: 2 } })
    await toggle(voting, 3, true)
    expect(voting.vote()).toEqual({ choices: [3] })
    await toggle(voting, 1, true)
    expect(voting.vote()).toEqual({ choices: [3, 1] })
    await toggle(voting, 2, true)
    expect(voting.vote()).toBeUndefined()
    await toggle(voting, 3, false)
    expect(voting.vote()).toEqual({ choices: [1, 2] })
    await toggle(voting, 1, false)
    await toggle(voting, 2, false)
    expect(voting.vote()).toBeUndefined()
  })

  test('has no upper limit when max is 0', async () => {
    const voting = mountVoting(method, { settings: { min: 1, max: 0 } })
    for (const pk of [1, 2, 3]) await toggle(voting, pk, true)
    expect(voting.vote()).toEqual({ choices: [1, 2, 3] })
  })

  test('starts from an earlier vote', async () => {
    const voting = mountVoting(method, {
      modelValue: { choices: [2] },
      settings: { min: 1, max: 0 }
    })
    expect(
      [1, 2, 3].map(
        (pk) =>
          voting.proposal(pk).get<HTMLInputElement>('input').element.checked
      )
    ).toEqual([false, true, false])
    await toggle(voting, 1, true)
    expect(voting.vote()).toEqual({ choices: [2, 1] })
  })

  test('flagged proposals must also be within the range', async () => {
    const { selectFlagged, vote } = mountVoting(method, {
      settings: { min: 1, max: 2 }
    })
    await selectFlagged([1, 3])
    expect(vote()).toEqual({ choices: [1, 3] })
    await selectFlagged([1, 2, 3])
    expect(vote()).toBeUndefined()
  })
})

test.each([
  ['combined_simple', null],
  ['majority', null],
  ['schulze', { stars: 5, deny_proposal: true }],
  ['scottish_stv', { winners: 2 }],
  ['dutt', { min: 1, max: 0 }]
])('%s can not be changed when disabled', async (method, settings) => {
  const { updates, wrapper } = mountVoting(method, {
    disabled: true,
    settings
  })
  const controls = wrapper.findAll<HTMLButtonElement | HTMLInputElement>(
    'button, input'
  )
  expect(controls.length).toBeGreaterThan(0)
  expect(controls.every(({ element }) => element.disabled)).toBe(true)
  expect(wrapper.find('.flag-selector').exists()).toBe(false)
  for (const control of controls) await control.trigger('click')
  expect(updates()).toEqual([])
})
