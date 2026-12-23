import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  computed,
  type MaybeRefOrGetter,
  shallowReactive,
  shallowRef,
  toValue
} from 'vue'

import { VAlert, VBtn } from 'vuetify/components'

import Dropdown from '@/components/Dropdown.vue'
import type { Vote } from '@/contentTypes/types'
import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import PollBallot from './PollBallot.vue'
import PollView from './PollView.vue'
import { type Poll, PollState } from './types'
import { isClearedVote } from './utils'

const state = shallowRef(PollState.Ongoing)
const denied = shallowRef<object[]>([])
const nextUnvoted = shallowRef<Pick<Poll, 'pk' | 'title'>>()
const isVoter = shallowRef(true)
// By poll
const userVotes = shallowReactive(new Map<number, Vote>())

vi.mock('./usePoll', () => ({
  default: (pollId: MaybeRefOrGetter<number>) => ({
    approved: computed(() => [{ pk: 1 }]),
    canVote: computed(() => isVoter.value && state.value === PollState.Ongoing),
    denied,
    isFinished: computed(() => state.value === PollState.Finished),
    isPollVoter: isVoter,
    isOngoing: computed(() => state.value === PollState.Ongoing),
    nextUnvoted,
    poll: computed(() => ({
      pk: toValue(pollId),
      proposals: [],
      state: state.value,
      title: `Poll ${toValue(pollId)}`
    })),
    proposals: computed(() => []),
    userVote: computed(() => userVotes.get(toValue(pollId))),
    userVoteCleared: computed(() => {
      const vote = userVotes.get(toValue(pollId))
      return !!vote && isClearedVote(vote)
    }),
    // Not relevant here
    ...Object.fromEntries(
      [
        'canChange',
        'canChangeState',
        'canDelete',
        'electoralRegister',
        'erMethod',
        'isPrivateOrUpcoming',
        'isWithheld',
        'pollMethodName',
        'pollPlugin',
        'resultComponent'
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
  default: {
    props: { disabled: Boolean, initialVote: Object },
    emits: ['votingComplete'],
    render: () => null
  }
}))

beforeEach(() => {
  state.value = PollState.Ongoing
  denied.value = []
  nextUnvoted.value = undefined
  isVoter.value = true
  userVotes.clear()
})

const CONTENT = { choice: 1 }
function voteIn(poll: number, data: Partial<Vote> = {}): Vote {
  return { pk: poll, poll, abstain: false, vote: CONTENT, ...data }
}

function mountView() {
  const wrapper = mount(PollView, {
    props: { meetingId: 1, pollId: 1 },
    global: { plugins: [vuetify, i18n], stubs: { RouterLink: true } }
  })
  const ballot = () => wrapper.findComponent(PollBallot)
  const button = (text: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === text)
  return {
    ballot,
    button,
    async changeVote() {
      await button('View and change vote')!.trigger('click')
    },
    hasBallot: () => ballot().exists(),
    async open(pollId: number) {
      await wrapper.setProps({ pollId })
      await flushPromises()
    },
    /** The vote is stored before the ballot says it's complete */
    async vote(pollId: number) {
      const { vm } = ballot()
      userVotes.set(pollId, voteIn(pollId))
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
  userVotes.set(1, voteIn(1))
  const { changeVote, hasBallot, vote } = mountView()
  expect(hasBallot()).toBe(false)
  await changeVote()
  expect(hasBallot()).toBe(true)

  // The same vote again, over the socket
  userVotes.set(1, voteIn(1))
  await flushPromises()
  expect(hasBallot()).toBe(true)

  await vote(1)
  expect(hasBallot()).toBe(false)
})

test('opening another poll stops changing the vote', async () => {
  userVotes.set(1, voteIn(1))
  userVotes.set(2, voteIn(2))
  const { changeVote, hasBallot, open } = mountView()
  await changeVote()
  await open(2)
  expect(hasBallot()).toBe(false)
  await open(1)
  expect(hasBallot()).toBe(false)
})

test.each([
  [1, 'Denied proposal'],
  [2, 'Denied proposals']
])('the heading fits %i denied', (count, title) => {
  state.value = PollState.Finished
  denied.value = Array.from({ length: count }, (_, pk) => ({ pk }))
  const { wrapper } = mountView()
  expect(wrapper.getComponent(Dropdown).props('title')).toBe(title)
})

describe('ongoing poll', () => {
  test('confirms a vote, which can then be changed', async () => {
    const { ballot, button, changeVote, vote, wrapper } = mountView()
    const confirmed = () =>
      wrapper
        .findAllComponents(VAlert)
        .some((a) => a.props('text')?.startsWith('Your vote has been accepted'))
    expect(confirmed()).toBe(false)
    expect(button('View and change vote')).toBeUndefined()

    await vote(1)
    expect(confirmed()).toBe(true)
    await changeVote()
    expect(confirmed()).toBe(false)
    expect(ballot().props('initialVote')).toEqual(CONTENT)
  })

  test('changing an abstained vote starts with an empty ballot', async () => {
    userVotes.set(1, voteIn(1, { abstain: true, vote: null }))
    const { ballot, changeVote } = mountView()
    await changeVote()
    expect(ballot().props('initialVote')).toBeUndefined()
  })

  test('links to the next poll to vote in', () => {
    expect(mountView().button('Next: Poll 2')).toBeUndefined()
    nextUnvoted.value = { pk: 2, title: 'Poll 2' }
    expect(mountView().button('Next: Poll 2')!.props('to')).toEqual({
      name: 'poll',
      params: { pid: 2, pslug: 'poll-2' }
    })
  })

  test('the ballot is disabled for others than voters', () => {
    expect(mountView().ballot().props('disabled')).toBe(false)
    isVoter.value = false
    const { ballot, wrapper } = mountView()
    expect(ballot().props('disabled')).toBe(true)
    expect(wrapper.text()).toContain('Not a voter')
  })
})

describe('own vote in a finished poll', () => {
  /** Mounts the content of the dialog in place */
  function mountOwnVote(vote?: Vote) {
    state.value = PollState.Finished
    if (vote) userVotes.set(1, vote)
    const wrapper = mount(PollView, {
      props: { meetingId: 1, pollId: 1 },
      global: {
        plugins: [vuetify, i18n],
        stubs: {
          DefaultDialog: {
            props: ['title'],
            template:
              '<div v-if="title === `Your vote`" class="own-vote"><slot name="activator" :props="{}" /><slot :close="() => {}" /></div>'
          },
          RouterLink: true
        }
      }
    })
    return {
      ballot: () => wrapper.findComponent(PollBallot),
      hasDialog: () => wrapper.find('.own-vote').exists(),
      showButton: () =>
        wrapper
          .findAllComponents(VBtn)
          .find((b) => b.props('text') === 'Show your vote')!,
      text: () => wrapper.get('.own-vote').text()
    }
  }

  test('is shown in a disabled ballot', () => {
    const { ballot, showButton } = mountOwnVote(voteIn(1))
    expect(showButton().props('disabled')).toBe(false)
    expect(ballot().props('disabled')).toBe(true)
    expect(ballot().props('initialVote')).toEqual(CONTENT)
  })

  test.each([
    ['missing', undefined, 'You did not vote in this poll.', false],
    [
      'abstained',
      voteIn(1, { abstain: true, vote: null }),
      'You abstained from voting in this poll.',
      false
    ],
    [
      'cleared',
      voteIn(1, { vote: null }),
      'Your vote was cleared after the meeting.',
      true
    ]
  ])('is explained when %s', (_, vote, explanation, disabled) => {
    const { ballot, showButton, text } = mountOwnVote(vote)
    expect(text()).toContain(explanation)
    expect(ballot().exists()).toBe(false)
    expect(showButton().props('disabled')).toBe(disabled)
  })

  test('is not offered to others than voters', () => {
    isVoter.value = false
    expect(mountOwnVote().hasDialog()).toBe(false)
  })
})
