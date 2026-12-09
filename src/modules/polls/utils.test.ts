import { expect, test } from 'vitest'

import { acceptsProposalCount, isClearedVote } from './utils'

const base = { pk: 1, poll: 2 }

test('recognises cleared votes', () => {
  expect(isClearedVote({ ...base, abstain: false, vote: null })).toBe(true)
  expect(isClearedVote({ ...base, abstain: true, vote: null })).toBe(false)
  expect(isClearedVote({ ...base, abstain: false, vote: { approve: [] } })).toBe(
    false
  )
})

test('checks proposal count against method limits', () => {
  const atLeastTwo = { proposalsMin: 2 }
  expect(acceptsProposalCount(atLeastTwo, 1)).toBe(false)
  expect(acceptsProposalCount(atLeastTwo, 2)).toBe(true)
  expect(acceptsProposalCount(atLeastTwo, 20)).toBe(true)
  const exactlyTwo = { proposalsMin: 2, proposalsMax: 2 }
  expect(acceptsProposalCount(exactlyTwo, 2)).toBe(true)
  expect(acceptsProposalCount(exactlyTwo, 3)).toBe(false)
})
