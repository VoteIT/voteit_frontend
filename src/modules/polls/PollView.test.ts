import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { computed, type MaybeRefOrGetter, shallowReactive, toValue } from 'vue'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import PollBallot from './PollBallot.vue'
import PollView from './PollView.vue'
import { PollState } from './types'

// By poll
const userVotes = shallowReactive(new Map<number, object>())

vi.mock('./usePoll', () => ({
  default: (pollId: MaybeRefOrGetter<number>) => ({
    approved: computed(() => [{ pk: 1 }]),
    canVote: computed(() => true),
    denied: computed(() => []),
    isFinished: computed(() => false),
    isOngoing: computed(() => true),
    poll: computed(() => ({
      pk: toValue(pollId),
      proposals: [],
      state: PollState.Ongoing,
      title: `Poll ${toValue(pollId)}`
    })),
    proposals: computed(() => []),
    userVote: computed(() => userVotes.get(toValue(pollId))),
    // Not relevant here
    ...Object.fromEntries(
      [
        'canChange',
        'canChangeState',
        'canDelete',
        'electoralRegister',
        'erMethod',
        'isPollVoter',
        'isPrivateOrUpcoming',
        'isWithheld',
        'nextUnvoted',
        'pollMethodName',
        'pollPlugin',
        'resultComponent',
        'userVoteCleared'
      ].map((key) => [key, computed(() => undefined)])
    ),
    voteCount: computed(() => ({}))
  })
}))
vi.mock('vue-router', async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn() })
}))
vi.mock('@/socket/useChannel', () => ({ default: vi.fn() }))
vi.mock('../agendas/contentTypes', () => ({ agendaItemChannel: {} }))
vi.mock('../agendas/useAgendaStore', () => ({
  default: () => ({ getAgendaItem: () => undefined })
}))
vi.mock('../meetings/useMeeting', () => ({
  default: () => ({ meeting: computed(() => undefined) })
}))
vi.mock('../meetings/useMeetingTitle', () => ({ default: vi.fn() }))
vi.mock('../proposals/useProposalOrdering', () => ({
  default: () => ({ proposalOrderingTitle: '' })
}))
vi.mock('./contentTypes', () => ({ pollType: {} }))

const { Empty } = vi.hoisted(() => ({ Empty: { render: () => null } }))
vi.mock('@/components/WorkflowState.vue', () => ({ default: Empty }))
vi.mock('../proposals/ProposalCard.vue', () => ({ default: Empty }))
vi.mock('./EditPollForm.vue', () => ({ default: Empty }))
vi.mock('./WithheldResult.vue', () => ({ default: Empty }))
vi.mock('./PollBallot.vue', () => ({
  default: { emits: ['votingComplete'], render: () => null }
}))

beforeEach(() => {
  userVotes.clear()
})

function mountView() {
  const wrapper = mount(PollView, {
    props: { meetingId: 1, pollId: 1 },
    global: { plugins: [vuetify, i18n], stubs: { RouterLink: true } }
  })
  const ballot = () => wrapper.findComponent(PollBallot)
  return {
    async changeVote() {
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'View and change vote')!
        .trigger('click')
    },
    hasBallot: () => ballot().exists(),
    async open(pollId: number) {
      await wrapper.setProps({ pollId })
      await flushPromises()
    },
    /** The vote is stored before the ballot says it's complete */
    async vote(pollId: number) {
      const { vm } = ballot()
      userVotes.set(pollId, { pk: pollId })
      vm.$emit('votingComplete')
      await flushPromises()
    },
    wrapper
  }
}

test('voting closes the ballot, but not that of the next poll', async () => {
  const { hasBallot, open, vote } = mountView()
  expect(hasBallot()).toBe(true)
  await vote(1)
  expect(hasBallot()).toBe(false)
  await open(2)
  expect(hasBallot()).toBe(true)
  await open(1)
  expect(hasBallot()).toBe(false)
})

test('the ballot is open while changing a vote', async () => {
  userVotes.set(1, { pk: 1 })
  const { changeVote, hasBallot, vote } = mountView()
  expect(hasBallot()).toBe(false)
  await changeVote()
  expect(hasBallot()).toBe(true)

  // The same vote again, over the socket
  userVotes.set(1, { pk: 1 })
  await flushPromises()
  expect(hasBallot()).toBe(true)

  await vote(1)
  expect(hasBallot()).toBe(false)
})

test('opening another poll stops changing the vote', async () => {
  userVotes.set(1, { pk: 1 })
  userVotes.set(2, { pk: 2 })
  const { changeVote, hasBallot, open } = mountView()
  await changeVote()
  await open(2)
  expect(hasBallot()).toBe(false)
  await open(1)
  expect(hasBallot()).toBe(false)
})
