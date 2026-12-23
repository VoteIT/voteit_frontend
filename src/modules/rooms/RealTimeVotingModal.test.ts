import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, type Ref, shallowReactive } from 'vue'
import { VAlert, VBtn } from 'vuetify/components'

import Dropdown from '@/components/Dropdown.vue'
import type { Vote } from '@/contentTypes/types'
import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import PollBallot from '../polls/PollBallot.vue'
import { type Poll, PollState } from '../polls/types'
import RealTimeVotingModal from './RealTimeVotingModal.vue'

const polls = [1, 2, 3].map(
  (pk) =>
    ({
      pk,
      meeting: 1,
      proposals: [],
      started: `2026-01-0${pk}`,
      state: PollState.Ongoing,
      title: `Poll ${pk}`
    }) as unknown as Poll
)
// By poll
const userVotes = shallowReactive(new Map<number, Vote>())

const { canVote } = vi.hoisted(() => ({
  canVote: ({ pk }: { pk: number }) => pk !== 2 // Not in the register of poll 2
}))
vi.mock('../polls/rules', () => ({ canVote }))
vi.mock('../meetings/useMeetingId', () => ({
  default: () => computed(() => 1)
}))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({
    filterPolls: (predicate: (poll: Poll) => boolean) =>
      polls.filter(predicate),
    getUserVote: ({ pk }: Poll) => userVotes.get(pk)
  })
}))
vi.mock('../polls/usePoll', () => ({
  default: (pk: Ref<number>) => {
    const poll = computed(() => polls.find((p) => p.pk === pk.value)!)
    return {
      canVote: computed(() => canVote(poll.value)),
      isOngoing: computed(() => true),
      nextUnvoted: computed(() =>
        polls.find(
          (p) => p.pk !== pk.value && canVote(p) && !userVotes.has(p.pk)
        )
      ),
      poll,
      pollMethodName: computed(() => 'Method'),
      pollStatus: computed(() => undefined),
      proposals: computed(() => []),
      resultComponent: computed(() => undefined),
      userVote: computed(() => userVotes.get(pk.value)),
      voteCount: computed(() => ({}))
    }
  }
}))
vi.mock('../polls/registry', () => ({
  pollPlugins: { getName: () => 'Method' }
}))
vi.mock('../polls/contentTypes', () => ({
  pollType: { sm: { getState: () => ({ translate: () => 'Ongoing' }) } }
}))
const { Empty } = vi.hoisted(() => ({ Empty: { render: () => null } }))
vi.mock('@/components/WorkflowState.vue', () => ({ default: Empty }))
vi.mock('../polls/PollProgress.vue', () => ({ default: Empty }))
vi.mock('../polls/PollBallot.vue', () => ({
  default: {
    props: { disabled: Boolean, initialVote: Object, poll: Object },
    emits: ['votingComplete'],
    render: () => null
  }
}))

// Missing in happy-dom, but used by v-dialog
vi.stubGlobal('visualViewport', new EventTarget())

enableAutoUnmount(afterEach)
beforeEach(() => userVotes.clear())

const CONTENT = { choice: 1 }
function voteIn(poll: number, data: Partial<Vote> = {}): Vote {
  return { pk: poll, poll, abstain: false, vote: CONTENT, ...data }
}

async function mountModal(openPoll?: number) {
  const wrapper = mount(RealTimeVotingModal, {
    attachTo: document.body,
    props: { openPoll },
    global: { plugins: [vuetify, i18n] }
  })
  await flushPromises()
  const ballot = () => wrapper.findComponent(PollBallot)
  const button = (text: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === text)
  const items = () => [
    ...document.querySelectorAll<HTMLElement>('#selection .cursor-pointer')
  ]
  return {
    ballot,
    async broadcast(openPoll: number | null) {
      await wrapper.setProps({ openPoll })
      await flushPromises()
    },
    button,
    changeVote: () => button('View and change vote')!.trigger('click'),
    async close() {
      await wrapper
        .findAllComponents(VBtn)
        .find((b) => b.props('icon') === 'mdi-close')!
        .trigger('click')
      await flushPromises()
    },
    isConfirmed: () =>
      wrapper
        .findAllComponents(VAlert)
        .some((a) =>
          a.props('text')?.startsWith('Your vote has been accepted')
        ),
    items,
    async select(poll: number) {
      items()[poll - 1].click()
      await flushPromises()
    },
    title: () => document.querySelector('#poll h2')?.textContent?.trim(),
    /** The vote is stored before the ballot says it's complete */
    async vote(poll: number) {
      const { vm } = ballot()
      userVotes.set(poll, voteIn(poll))
      vm.$emit('votingComplete')
      await flushPromises()
    },
    wrapper
  }
}

test.each([1, 2])(
  'each poll shows whether it is voted in, with poll %i selected',
  async (openPoll) => {
    userVotes.set(3, voteIn(3))
    const { items } = await mountModal(openPoll)
    expect(
      items().map((el) => el.lastElementChild!.textContent!.trim())
    ).toEqual(['You have not voted', 'Ongoing', 'You have voted'])
  }
)

describe('voting', () => {
  test('confirms the vote, and goes on to the next poll', async () => {
    const { ballot, button, isConfirmed, title, vote } = await mountModal(1)
    expect(ballot().props('poll').pk).toBe(1)
    expect(isConfirmed()).toBe(false)

    await vote(1)
    expect(ballot().exists()).toBe(false)
    expect(isConfirmed()).toBe(true)

    await button('Next: Poll 3')!.trigger('click')
    expect(title()).toBe('Poll 3')
    expect(ballot().props('poll').pk).toBe(3)
    expect(isConfirmed()).toBe(false)

    await vote(3)
    expect(button('Next: Poll 1')).toBeUndefined()
  })

  test('the ballot stays open while changing a vote', async () => {
    userVotes.set(1, voteIn(1))
    const { ballot, changeVote, isConfirmed, vote } = await mountModal(1)
    expect(ballot().exists()).toBe(false)
    await changeVote()
    expect(ballot().props('initialVote')).toEqual(CONTENT)

    // The same vote again, over the socket
    userVotes.set(1, voteIn(1))
    await flushPromises()
    expect(ballot().exists()).toBe(true)

    await vote(1)
    expect(ballot().exists()).toBe(false)
    expect(isConfirmed()).toBe(true)
  })

  test('changing an abstained vote starts with an empty ballot', async () => {
    userVotes.set(1, voteIn(1, { abstain: true, vote: null }))
    const { ballot, changeVote, isConfirmed } = await mountModal(1)
    expect(isConfirmed()).toBe(true)
    await changeVote()
    expect(ballot().props('initialVote')).toBeUndefined()
  })

  test('selecting another poll stops changing the vote', async () => {
    userVotes.set(1, voteIn(1))
    userVotes.set(3, voteIn(3))
    const { ballot, changeVote, select } = await mountModal(1)
    await changeVote()
    await select(3)
    expect(ballot().exists()).toBe(false)
    await select(1)
    expect(ballot().exists()).toBe(false)
  })

  test('others than voters can only view the ballot', async () => {
    const { ballot, button, wrapper } = await mountModal(2)
    expect(ballot().exists()).toBe(false)
    expect(button('View and change vote')).toBeUndefined()
    await wrapper.getComponent(Dropdown).get('button').trigger('click')
    expect(ballot().props('disabled')).toBe(true)
  })
})

describe('broadcast', () => {
  test('opens the broadcasted poll', async () => {
    const { ballot, broadcast } = await mountModal()
    expect(ballot().exists()).toBe(false)
    await broadcast(3)
    expect(ballot().props('poll').pk).toBe(3)
  })

  test('of another poll leaves an open ballot alone', async () => {
    const { ballot, broadcast, title } = await mountModal(1)
    const { vm } = ballot()
    await broadcast(3)
    expect(title()).toBe('Poll 1')
    expect(ballot().vm).toBe(vm)
  })

  test('ending leaves an open ballot alone', async () => {
    const { ballot, broadcast } = await mountModal(1)
    const { vm } = ballot()
    await broadcast(null)
    expect(ballot().vm).toBe(vm)
  })

  test('opens the next broadcasted poll once closed', async () => {
    const { broadcast, close, title } = await mountModal(1)
    await close()
    await broadcast(3)
    expect(title()).toBe('Poll 3')
  })
})
