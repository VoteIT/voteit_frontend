import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, shallowRef } from 'vue'
import { VAlert, VBtn } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'
import { ApiError } from '@/utils/restApi'

import type { Poll } from '../polls/types'
import type { Proposal } from '../proposals/types'
import PollModal from './PollModal.vue'
import StartPollModal from './StartPollModal.vue'

const { createPoll, handleBroadcast } = vi.hoisted(() => ({
  createPoll: vi.fn(),
  handleBroadcast: vi.fn()
}))
const isBroadcasting = shallowRef(true)
const ongoingPolls = shallowRef<Pick<Poll, 'title' | 'proposals'>[]>([])

vi.mock('../agendas/useAgendaId', () => ({ default: () => computed(() => 2) }))
vi.mock('../agendas/useAgendaItem', () => ({
  default: () => ({ nextPollTitle: computed(() => 'Item 1') })
}))
vi.mock('../meetings/useMeetingId', () => ({
  default: () => computed(() => 1)
}))
vi.mock('../rooms/useRoomId', () => ({ default: () => computed(() => 3) }))
vi.mock('../rooms/useRoom', () => ({
  default: () => ({ handleBroadcast, isBroadcasting })
}))
vi.mock('../polls/useMeetingPolls', () => ({
  default: () => ({ meetingOngoingPolls: ongoingPolls })
}))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({ createPoll, getPoll: (pk: number) => ({ pk }) })
}))
vi.mock('./PollModal.vue', () => ({
  default: { props: ['data'], render: () => null }
}))

beforeEach(() => {
  createPoll.mockReset().mockResolvedValue({ pk: 9 })
  handleBroadcast.mockReset().mockResolvedValue(undefined)
  isBroadcasting.value = true
  ongoingPolls.value = []
})

async function mountModal(props: object = {}) {
  const wrapper = mount(StartPollModal, {
    props: {
      methodName: 'combined_simple',
      proposals: [{ pk: 11 }, { pk: 12 }] as Proposal[],
      settings: null,
      ...props
    },
    global: { plugins: [vuetify, i18n] }
  })
  await flushPromises()
  return {
    alert: () => wrapper.findComponent(VAlert),
    async click(text: string) {
      await wrapper
        .findAllComponents(VBtn)
        .find((b) => b.props('text') === text)!
        .trigger('click')
      await flushPromises()
    },
    pollModal: () => wrapper.findComponent(PollModal),
    wrapper
  }
}

function apiError(data: unknown) {
  return new ApiError(400, data, new Headers(), 'HTTP 400')
}

describe('when broadcasting', () => {
  test('starts the poll right away, and broadcasts it', async () => {
    const { pollModal } = await mountModal()
    expect(createPoll.mock.calls).toEqual([
      [
        {
          agenda_item: 2,
          meeting: 1,
          method_name: 'combined_simple',
          proposals: [11, 12],
          settings: null,
          start: true,
          title: 'Item 1',
          withheld_result: false
        }
      ]
    ])
    expect(handleBroadcast.mock.calls).toEqual([[{ poll: 9 }]])
    expect(pollModal().props('data')).toEqual({ pk: 9 })
  })

  test('uses the values from the form', async () => {
    const values = {
      p_ord: 'a',
      settings: { stars: 7, deny_proposal: true },
      title: 'Budget',
      withheld_result: true
    }
    await mountModal({ methodName: 'schulze', ...values })
    expect(createPoll).toHaveBeenCalledWith(
      expect.objectContaining({ method_name: 'schulze', ...values })
    )
  })

  test('explains why the poll could not be started', async () => {
    createPoll.mockRejectedValue(apiError(['Meeting is not ongoing']))
    const { alert, click, pollModal, wrapper } = await mountModal()
    expect(alert().props('text')).toBe('Meeting is not ongoing')
    expect(pollModal().exists()).toBe(false)
    expect(handleBroadcast).not.toHaveBeenCalled()
    await click('Close')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })
})

describe('when the started poll could not be broadcasted', () => {
  beforeEach(() => {
    handleBroadcast.mockRejectedValueOnce(apiError(['Room is closed']))
  })

  test('shows the poll with an error, until it works', async () => {
    const { alert, click, pollModal } = await mountModal()
    expect(pollModal().exists()).toBe(true)
    expect(alert().props('text')).toBe('Room is closed')

    handleBroadcast.mockRejectedValueOnce(apiError(['Still closed']))
    await click('Try again')
    expect(alert().props('text')).toBe('Still closed')

    await click('Try again')
    expect(alert().exists()).toBe(false)
    expect(handleBroadcast.mock.calls).toEqual(
      Array.from({ length: 3 }, () => [{ poll: 9 }])
    )
    expect(createPoll).toHaveBeenCalledOnce()
  })
})

describe('when proposals are in an ongoing poll', () => {
  beforeEach(() => {
    ongoingPolls.value = [
      { title: 'Overlapping', proposals: [12, 13] },
      { title: 'Unrelated', proposals: [14] }
    ]
  })

  test('starts the poll once confirmed', async () => {
    const { click, pollModal, wrapper } = await mountModal()
    expect(createPoll).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Overlapping')
    expect(wrapper.text()).not.toContain('Unrelated')
    await click('Start poll')
    expect(createPoll).toHaveBeenCalledOnce()
    expect(pollModal().exists()).toBe(true)
  })

  test('starts nothing when cancelled', async () => {
    const { click, wrapper } = await mountModal()
    await click('Cancel')
    expect(createPoll).not.toHaveBeenCalled()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  test('only the selected proposals matter', async () => {
    await mountModal({ proposals: [{ pk: 11 }] })
    expect(createPoll).toHaveBeenCalledOnce()
  })
})

describe('when not broadcasting', () => {
  const TAKE_OVER = 'Take over broadcast'

  beforeEach(() => {
    isBroadcasting.value = false
    handleBroadcast.mockImplementation(async () => {
      isBroadcasting.value = true
    })
  })

  test('takes over the broadcast before starting the poll', async () => {
    const { click, pollModal } = await mountModal()
    expect(createPoll).not.toHaveBeenCalled()
    await click(TAKE_OVER)
    expect(handleBroadcast.mock.calls).toEqual([
      [{ agenda_item: 2, highlighted: [11, 12], send_proposals: true }],
      [{ poll: 9 }]
    ])
    expect(createPoll).toHaveBeenCalledOnce()
    expect(handleBroadcast.mock.invocationCallOrder[0]).toBeLessThan(
      createPoll.mock.invocationCallOrder[0]
    )
    expect(pollModal().exists()).toBe(true)
  })

  test('starts nothing when the takeover fails, until it works', async () => {
    handleBroadcast.mockRejectedValueOnce(apiError(['Room is closed']))
    const { click, wrapper } = await mountModal()
    await click(TAKE_OVER)
    expect(createPoll).not.toHaveBeenCalled()
    expect(
      wrapper.findAllComponents(VAlert).map((a) => a.props('text'))
    ).toContain('Room is closed')

    await click(TAKE_OVER)
    expect(createPoll).toHaveBeenCalledOnce()
  })

  test('asks before starting a poll with proposals in an ongoing one', async () => {
    ongoingPolls.value = [{ title: 'Overlapping', proposals: [12] }]
    const { click, wrapper } = await mountModal()
    await click(TAKE_OVER)
    expect(createPoll).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Overlapping')
    await click('Start poll')
    expect(createPoll).toHaveBeenCalledOnce()
  })

  test('broadcasts a poll that is already started, not a new one', async () => {
    isBroadcasting.value = true
    const { click, pollModal } = await mountModal()
    // Someone else takes over
    isBroadcasting.value = false
    handleBroadcast.mockClear()
    await flushPromises()
    expect(pollModal().exists()).toBe(false)

    await click(TAKE_OVER)
    expect(createPoll).toHaveBeenCalledOnce()
    expect(handleBroadcast).toHaveBeenLastCalledWith({ poll: 9 })
    expect(pollModal().exists()).toBe(true)
  })

  test('starts nothing when cancelled', async () => {
    const { click, wrapper } = await mountModal()
    await click('Cancel')
    expect(handleBroadcast).not.toHaveBeenCalled()
    expect(createPoll).not.toHaveBeenCalled()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })
})
