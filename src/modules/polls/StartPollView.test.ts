import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, shallowRef } from 'vue'
import { VBtn, VExpansionPanelTitle } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'
import { ApiError } from '@/utils/restApi'

import { type Proposal, ProposalState } from '../proposals/types'
import './methods'
import ProposalSelect from './ProposalSelect.vue'
import StartPollView from './StartPollView.vue'

const { add, dialogAlert, push } = vi.hoisted(() => ({
  add: vi.fn(),
  dialogAlert: vi.fn(),
  push: vi.fn()
}))
const ongoing = shallowRef(true)

const proposals = [
  [1, 2, ProposalState.Published],
  [2, 2, ProposalState.Published],
  [3, 2, ProposalState.Approved],
  [4, 2, ProposalState.Retracted], // Not pollable
  [5, 6, ProposalState.Published]
].map(
  ([pk, agenda_item, state]) =>
    ({ pk, agenda_item, body: `Proposal ${pk}`, state }) as Proposal
)

vi.mock('@/utils', async (original) => ({
  ...(await original<object>()),
  dialogAlert
}))
vi.mock('vue-router', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push })
}))
vi.mock('@/composables/usePermission', () => ({ default: vi.fn() }))
vi.mock('../agendas/useAgenda', () => ({
  default: () => ({ agenda: computed(() => [{ pk: 2 }, { pk: 6 }]) })
}))
vi.mock('../agendas/useAgendaItem', () => ({
  default: () => ({
    agendaItem: computed(() => ({ pk: 2 })),
    meetingAndAiOngoing: ongoing,
    nextPollTitle: computed(() => 'Item 1')
  })
}))
vi.mock('../meetings/useMeeting', () => ({ default: () => ({}) }))
vi.mock('../meetings/useMeetingTitle', () => ({ default: vi.fn() }))
vi.mock('../organisations/useOrgStore', () => ({
  default: () => ({
    getOrganisationComponent: () => undefined,
    organisation: {}
  })
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({
    getAiProposals: (ai: number, filter: (p: Proposal) => boolean) =>
      proposals.filter((p) => p.agenda_item === ai && filter(p))
  })
}))
vi.mock('./contentTypes', () => ({ pollType: { api: { add } } }))
vi.mock('./rules', () => ({ canAddPoll: () => true }))
vi.mock('./ProposalSelect.vue', () => ({
  default: {
    props: ['modelValue', 'proposals'],
    emits: ['update:modelValue'],
    render: () => null
  }
}))
vi.mock('@/components/Tag.vue', () => ({ default: { render: () => null } }))

beforeEach(() => {
  add.mockReset().mockResolvedValue({ pk: 9, title: 'Item 1' })
  dialogAlert.mockReset()
  push.mockReset()
  ongoing.value = true
})

function mountView() {
  const wrapper = mount(StartPollView, {
    props: { meetingId: 1, agendaId: 2 },
    global: { plugins: [vuetify, i18n], stubs: { RouterLink: true } }
  })
  const select = () => wrapper.getComponent(ProposalSelect)
  const button = (text: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === text)
  const methods = () => wrapper.findAllComponents(VExpansionPanelTitle)
  async function click(text: string) {
    await button(text)!.trigger('click')
    await flushPromises()
  }
  async function pick(pks: number[]) {
    select().vm.$emit('update:modelValue', pks)
    await flushPromises()
  }
  return {
    button,
    click,
    methods: () => methods().map((m) => m.text()),
    pick,
    /** Go through all steps, up to the form */
    async pickMethod(pks: number[], method: string) {
      await pick(pks)
      await click('Continue')
      await methods()
        .find((m) => m.text() === method)!
        .trigger('click')
      await flushPromises()
    },
    selected: () => select().props('modelValue'),
    offered: () =>
      select()
        .props('proposals')
        .map((p: Proposal) => p.pk),
    wrapper
  }
}

const SIMPLE = 'Accept / Reject / Abstain'
const MAJORITY = 'Contraproposal'
const SCHULZE = 'Schulze'
const STV = 'Scottish STV'

describe('proposals', () => {
  test('those in the agenda item that can be voted on are offered', () => {
    expect(mountView().offered()).toEqual([1, 2, 3])
  })

  test('at least one is required', async () => {
    const { button, pick } = mountView()
    expect(button('Continue')!.props('disabled')).toBe(true)
    await pick([1])
    expect(button('Continue')!.props('disabled')).toBe(false)
  })

  test('the button for all toggles published ones only', async () => {
    const { click, pick, selected } = mountView()
    const ALL = 'All'
    await pick([3])
    await click(ALL)
    expect(selected()).toEqual([3, 1, 2])
    await click(ALL)
    expect(selected()).toEqual([3])
  })

  test('are cleared when going to another agenda item', async () => {
    const { offered, pickMethod, selected, wrapper } = mountView()
    await pickMethod([1, 2], SIMPLE)
    await wrapper.setProps({ agendaId: 6 })
    expect(selected()).toEqual([])
    expect(offered()).toEqual([5])
  })
})

test('methods depend on the number of proposals', async () => {
  const one = mountView()
  await one.pick([1])
  await one.click('Continue')
  expect(one.methods()).toEqual([SIMPLE])

  const two = mountView()
  await two.pick([1, 2])
  await two.click('Continue')
  expect(two.methods()).toContain(MAJORITY)
  expect(two.methods()).not.toContain(STV)

  const three = mountView()
  await three.pick([1, 2, 3])
  await three.click('Continue')
  expect(three.methods()).not.toContain(MAJORITY)
  expect(three.methods()).toContain(STV)
})

describe('creating a poll', () => {
  test.each([
    ['Create', false],
    ['Create and start', true]
  ])('%s', async (text, start) => {
    const { click, pickMethod } = mountView()
    await pickMethod([2, 1], SCHULZE)
    await click(text)
    expect(add.mock.calls).toEqual([
      [
        {
          agenda_item: 2,
          meeting: 1,
          method_name: 'schulze',
          p_ord: 'c',
          proposals: [2, 1],
          settings: { deny_proposal: true, stars: 5 },
          start,
          title: 'Item 1',
          withheld_result: false
        }
      ]
    ])
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'poll',
      params: { pid: 9, pslug: 'item-1' }
    })
  })

  test('can not start it unless the meeting and agenda item are ongoing', async () => {
    ongoing.value = false
    const { button, pickMethod } = mountView()
    await pickMethod([1], SIMPLE)
    expect(button('Create and start')).toBeUndefined()
    expect(button('Create')).toBeDefined()
  })

  test('requires a title', async () => {
    const { button, pickMethod, wrapper } = mountView()
    await pickMethod([1], SIMPLE)
    await wrapper.get('input[type="text"]').setValue('')
    await flushPromises()
    expect(button('Create')!.props('disabled')).toBe(true)
    expect(button('Create and start')!.props('disabled')).toBe(true)
  })

  test('stays, so it can be tried again, when it fails', async () => {
    add.mockRejectedValueOnce(
      new ApiError(400, ['Not allowed'], new Headers(), 'HTTP 400')
    )
    const { click, pickMethod } = mountView()
    await pickMethod([1], SIMPLE)
    await click('Create')
    expect(dialogAlert.mock.calls[0][0]).toContain('Not allowed')
    expect(push).not.toHaveBeenCalled()

    await click('Create')
    expect(add).toHaveBeenCalledTimes(2)
    expect(push).toHaveBeenCalledOnce()
  })
})
