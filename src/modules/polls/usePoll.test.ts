import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { shallowRef } from 'vue'

import { i18n } from '@/utils/locales'

import type {
  ElectoralRegister,
  ErMethod
} from '../meetings/electoralRegisters/types'
import type { Proposal } from '../proposals/types'
import { type Poll, PollState } from './types'
import usePoll from './usePoll'

const poll = shallowRef<Partial<Poll>>({})
const nextUnvoted = shallowRef<Partial<Poll>>()
const register = shallowRef<Pick<ElectoralRegister, 'source' | 'weights'>>()
const erMethods = shallowRef<Partial<ErMethod>[]>([])
const proposals = shallowRef<Partial<Proposal>[]>([])

vi.mock('./usePollStore', () => ({
  default: () => ({
    getNextUnvotedPoll: () => nextUnvoted.value,
    getPoll: (pk: number) => (pk === poll.value.pk ? poll.value : undefined)
  })
}))
vi.mock('./rules', () => ({}))
vi.mock('../auth/useAuthStore', () => ({
  // Orders 1, 2, 3 as 2, 3, 1
  default: () => ({ getUserRandomSortValue: (pk: number) => (pk + 1) % 3 })
}))
vi.mock('../meetings/electoralRegisters/useERStore', () => ({
  default: () => ({
    get erMethods() {
      return erMethods.value
    },
    getRegister: () => register.value
  })
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({
    getProposals: (pks: number[]) =>
      pks.map((pk) => proposals.value.find((p) => p.pk === pk))
  })
}))

beforeEach(() => {
  poll.value = { pk: 1, meeting: 1, proposals: [], state: PollState.Finished }
  nextUnvoted.value = undefined
  register.value = undefined
  erMethods.value = []
  proposals.value = []
})

function mountPoll(pk?: number) {
  let result!: ReturnType<typeof usePoll>
  mount(
    {
      setup() {
        result = usePoll(pk)
        return () => null
      }
    },
    { global: { plugins: [i18n] } }
  )
  return result
}

describe('proposal order', () => {
  function getOrder(p_ord: Poll['p_ord'], items: Partial<Proposal>[]) {
    proposals.value = items
    poll.value = { ...poll.value, p_ord, proposals: items.map((p) => p.pk!) }
    return mountPoll(1).proposals.value.map((p) => p.pk)
  }
  const items = [
    { pk: 1, body: '<p>Item 10</p>', created: '2026-01-02' },
    { pk: 2, body: '<h1>Äpple</h1>', created: '2026-01-01' },
    { pk: 3, body: '<p>Item <b>2</b></p>', created: '2026-01-03' }
  ]

  test('chronological', () => {
    expect(getOrder('c', items)).toEqual([2, 1, 3])
  })

  test('alphabetical goes by text, with numbers in number order', () => {
    expect(getOrder('a', items)).toEqual([2, 3, 1])
  })

  test('alphabetical has the oldest first when texts are the same', () => {
    expect(
      getOrder('a', [
        { pk: 1, body: '<p>Same</p>', created: '2026-01-02' },
        { pk: 2, body: 'Same', created: '2026-01-01' }
      ])
    ).toEqual([2, 1])
  })

  test("random follows the user's sort value", () => {
    expect(getOrder('r', items)).toEqual([2, 3, 1])
  })
})

describe('vote count', () => {
  beforeEach(() => {
    poll.value = {
      ...poll.value,
      abstain_count: 1,
      result: { approved: [], denied: [], vote_count: 5 }
    }
  })

  test('is out of the voters in the electoral register', () => {
    register.value = {
      weights: Array.from({ length: 8 }, (_, user) => ({ user, weight: 1 }))
    }
    poll.value = { ...poll.value, electoral_register: 1 }
    expect(mountPoll(1).voteCount.value).toEqual({
      abstains: 1,
      percentage: 75,
      text: '5 of 8 voted (1 abstained actively)',
      total: 8,
      voted: 6,
      votes: 5
    })
  })

  test('is out of the total weight when votes are weighted', () => {
    erMethods.value = [
      { name: 'other', handles_vote_weight: false },
      { name: 'weighted', handles_vote_weight: true }
    ]
    register.value = {
      source: 'weighted',
      weights: [
        { user: 1, weight: 9 },
        { user: 2, weight: 3 }
      ]
    }
    poll.value = { ...poll.value, electoral_register: 1 }
    expect(mountPoll(1).voteCount.value).toMatchObject({
      percentage: 50,
      text: '5 of 12 votes (1 abstains)',
      total: 12
    })
  })

  test('has no total without a register', () => {
    const { voteCount } = mountPoll(1)
    expect(voteCount.value).toEqual({
      abstains: 1,
      text: '5 voted, 1 abstained actively, no electoral register',
      voted: 6,
      votes: 5
    })
  })

  test('is zero without a result', () => {
    poll.value = {
      ...poll.value,
      abstain_count: undefined,
      result: undefined
    }
    expect(mountPoll(1).voteCount.value).toMatchObject({ voted: 0, votes: 0 })
  })
})

test('the next unvoted poll is never the current one', () => {
  nextUnvoted.value = { pk: 1 }
  expect(mountPoll(1).nextUnvoted.value).toBeUndefined()
  nextUnvoted.value = { pk: 2 }
  expect(mountPoll(1).nextUnvoted.value).toEqual({ pk: 2 })
})

test('has no values without a poll', () => {
  const { nextUnvoted, poll, proposals, voteCount } = mountPoll()
  expect(poll.value).toBeUndefined()
  expect(nextUnvoted.value).toBeUndefined()
  expect(proposals.value).toEqual([])
  expect(voteCount.value).toEqual({})
})
