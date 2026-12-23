import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'
import { ApiError, NetworkError } from '@/utils/restApi'

import PollBallot from './PollBallot.vue'
import type { Poll } from './types'

const { castVote, dialogAlert, dialogQuery } = vi.hoisted(() => ({
  castVote: vi.fn(),
  dialogAlert: vi.fn(),
  dialogQuery: vi.fn()
}))
vi.mock('@/utils', async (original) => ({
  ...(await original<object>()),
  dialogAlert,
  dialogQuery
}))
vi.mock('./usePollStore', () => ({ default: () => ({ castVote }) }))

// Stands in for the poll method's vote component, which updates its model
const { VoteStub } = vi.hoisted(() => ({
  VoteStub: {
    props: ['disabled', 'modelValue', 'poll', 'proposals'],
    emits: ['update:modelValue'],
    render: () => null
  }
}))
vi.mock('./registry', () => ({
  pollPlugins: {
    getPlugin: () => ({ getHelp: () => 'Help', voteComponent: VoteStub })
  }
}))

const VOTE = { choice: 1 }

beforeEach(() => {
  castVote.mockReset().mockResolvedValue({})
  dialogAlert.mockReset().mockResolvedValue(undefined)
  dialogQuery.mockReset().mockResolvedValue(true)
})

function mountBallot(props: { disabled?: boolean; initialVote?: object } = {}) {
  const wrapper = mount(PollBallot, {
    props: {
      poll: { pk: 7, method_name: 'majority' } as Poll,
      proposals: [],
      ...props
    },
    global: { plugins: [vuetify, i18n] }
  })
  const button = (icon: string) =>
    wrapper.findAll('button').find((b) => b.find(`.${icon}`).exists())!
  return {
    abstain: () => button('mdi-cancel'),
    completed: () => wrapper.emitted('votingComplete')?.length ?? 0,
    async setVote(vote?: object) {
      wrapper.getComponent(VoteStub).vm.$emit('update:modelValue', vote)
      await nextTick()
    },
    vote: () => button('mdi-vote'),
    wrapper
  }
}

function apiError(status: number, data: unknown = {}) {
  return new ApiError(status, data, new Headers(), `HTTP ${status}`)
}

describe('voting', () => {
  test('sends the vote, and is complete once accepted', async () => {
    let accept!: (value: object) => void
    castVote.mockReturnValue(new Promise((resolve) => (accept = resolve)))
    const { completed, setVote, vote } = mountBallot()
    await setVote(VOTE)
    await vote().trigger('click')
    expect(castVote.mock.calls).toEqual([[{ poll: 7, vote: VOTE }]])
    expect(completed()).toBe(0)
    expect(vote().classes()).toContain('v-btn--loading')

    accept({})
    await flushPromises()
    expect(completed()).toBe(1)
    expect(vote().classes()).not.toContain('v-btn--loading')
  })

  test('requires a valid vote', async () => {
    const { setVote, vote } = mountBallot()
    expect(vote().element.disabled).toBe(true)
    await setVote(VOTE)
    expect(vote().element.disabled).toBe(false)
    await setVote(undefined)
    expect(vote().element.disabled).toBe(true)
  })

  test('starts from an earlier vote', async () => {
    const { vote, wrapper } = mountBallot({ initialVote: VOTE })
    expect(wrapper.getComponent(VoteStub).props('modelValue')).toEqual(VOTE)
    await vote().trigger('click')
    expect(castVote).toHaveBeenCalledWith({ poll: 7, vote: VOTE })
  })

  test('has no buttons when disabled', () => {
    const { wrapper } = mountBallot({ disabled: true, initialVote: VOTE })
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.getComponent(VoteStub).props('disabled')).toBe(true)
  })
})

describe('abstaining', () => {
  test('needs no confirmation without a valid vote', async () => {
    const { abstain, completed } = mountBallot()
    await abstain().trigger('click')
    await flushPromises()
    expect(dialogQuery).not.toHaveBeenCalled()
    expect(castVote.mock.calls).toEqual([[{ poll: 7, abstain: true }]])
    expect(completed()).toBe(1)
  })

  test('clears a valid vote when confirmed', async () => {
    const { abstain, completed, wrapper } = mountBallot({ initialVote: VOTE })
    await abstain().trigger('click')
    await flushPromises()
    expect(dialogQuery).toHaveBeenCalledOnce()
    expect(castVote.mock.calls).toEqual([[{ poll: 7, abstain: true }]])
    expect(wrapper.getComponent(VoteStub).props('modelValue')).toBeUndefined()
    expect(completed()).toBe(1)
  })

  test('sends nothing when not confirmed', async () => {
    dialogQuery.mockResolvedValue(false)
    const { abstain, completed, vote } = mountBallot({ initialVote: VOTE })
    await abstain().trigger('click')
    await flushPromises()
    expect(castVote).not.toHaveBeenCalled()
    expect(completed()).toBe(0)
    expect(vote().element.disabled).toBe(false)
  })

  test('keeps the valid vote when the request fails', async () => {
    castVote.mockRejectedValue(apiError(403))
    const { abstain, completed, wrapper } = mountBallot({ initialVote: VOTE })
    await abstain().trigger('click')
    await flushPromises()
    expect(wrapper.getComponent(VoteStub).props('modelValue')).toEqual(VOTE)
    expect(completed()).toBe(0)
  })
})

describe('failed requests', () => {
  test.each([
    ['network', new NetworkError()],
    ['timeout', apiError(504)],
    ['server', apiError(500)]
  ])('resends the same vote after a %s error', async (_, error) => {
    castVote.mockRejectedValueOnce(error)
    const { completed, vote } = mountBallot({ initialVote: VOTE })
    await vote().trigger('click')
    await flushPromises()
    expect(dialogQuery).toHaveBeenCalledOnce()
    expect(castVote.mock.calls).toEqual([
      [{ poll: 7, vote: VOTE }],
      [{ poll: 7, vote: VOTE }]
    ])
    expect(completed()).toBe(1)
  })

  test('is not complete when the voter gives up', async () => {
    castVote.mockRejectedValue(new NetworkError())
    dialogQuery.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const { completed, vote } = mountBallot({ initialVote: VOTE })
    await vote().trigger('click')
    await flushPromises()
    expect(castVote).toHaveBeenCalledTimes(2)
    expect(completed()).toBe(0)
    expect(vote().classes()).not.toContain('v-btn--loading')
    expect(vote().element.disabled).toBe(false)
  })

  test('explains a rejected vote, without offering to try again', async () => {
    castVote.mockRejectedValue(apiError(400, { vote: ['Too many picked'] }))
    const { completed, vote } = mountBallot({ initialVote: VOTE })
    await vote().trigger('click')
    await flushPromises()
    expect(dialogAlert.mock.calls[0][0]).toContain('Too many picked')
    expect(dialogQuery).not.toHaveBeenCalled()
    expect(castVote).toHaveBeenCalledOnce()
    expect(completed()).toBe(0)
    expect(vote().classes()).not.toContain('v-btn--loading')
  })
})
