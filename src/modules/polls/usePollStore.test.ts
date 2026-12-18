import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'

// First, since it and ContentType import each other
import '@/composables/useContextRoles'
import { socket } from '@/socket'

import { agendaDeletedEvent } from '../agendas/events'
import { voteType } from './contentTypes'
import { Poll, PollState } from './types'
import usePollStore from './usePollStore'

// pks of the polls that the user is a voter in
const { votable } = vi.hoisted(() => ({ votable: [1, 2, 3, 5] }))
vi.mock('../auth/useAuthStore', () => ({ default: () => ({}) }))
vi.mock('./rules', () => ({
  canVote: ({ pk }: Poll) => votable.includes(pk)
}))

beforeEach(() => setActivePinia(createPinia()))

function send(action: string, payload: object) {
  socket.receive({ action, payload })
}
function addPoll(pk: number, state: PollState, agenda_item = 1) {
  send('poll.changed', { pk, state, agenda_item, meeting: 1, proposals: [] })
}

test('only ongoing polls the user can vote in, and has not, are counted', () => {
  const { countAiUnvotedPolls } = usePollStore()
  addPoll(1, PollState.Ongoing)
  addPoll(2, PollState.Ongoing)
  addPoll(3, PollState.Finished)
  addPoll(4, PollState.Ongoing) // Not a voter
  addPoll(5, PollState.Ongoing, 2) // Other agenda item
  expect(countAiUnvotedPolls(1)).toBe(2)

  send('vote.changed', { pk: 1, poll: 1 })
  expect(countAiUnvotedPolls(1)).toBe(1)
})

describe('castVote', () => {
  const poll = { pk: 1 } as Poll
  const vote = { pk: 9, poll: 1, abstain: false, vote: { choice: 1 } }

  test('stores the response, which the socket then updates', async () => {
    const add = vi.spyOn(voteType.api, 'add').mockResolvedValueOnce(vote)
    const { castVote, getUserVote } = usePollStore()
    await castVote({ poll: 1, vote: vote.vote })
    expect(add).toHaveBeenCalledWith({ poll: 1, vote: vote.vote })
    expect(getUserVote(poll)).toEqual(vote)

    const changed = { ...vote, abstain: true, vote: null }
    socket.receive({ action: 'vote.changed', payload: changed })
    expect(getUserVote(poll)).toEqual(changed)
  })

  test('replaces an earlier vote', async () => {
    const { castVote, getUserVote } = usePollStore()
    socket.receive({ action: 'vote.changed', payload: vote })
    const changed = { ...vote, vote: { choice: 2 } }
    vi.spyOn(voteType.api, 'add').mockResolvedValueOnce(changed)
    await castVote({ poll: 1, vote: changed.vote })
    expect(getUserVote(poll)).toEqual(changed)
  })

  test('stores nothing when the request fails', async () => {
    const error = new Error('Failed')
    vi.spyOn(voteType.api, 'add').mockRejectedValueOnce(error)
    const { castVote, getUserVote } = usePollStore()
    await expect(castVote({ poll: 1, abstain: true })).rejects.toBe(error)
    expect(getUserVote(poll)).toBeUndefined()
  })
})

describe('getNextUnvotedPoll', () => {
  const nextAfter = (pk?: number) => {
    const { getNextUnvotedPoll, getPoll } = usePollStore()
    return getNextUnvotedPoll(1, pk ? getPoll(pk) : undefined)?.pk
  }

  beforeEach(() => {
    usePollStore()
    for (const pk of [1, 2, 3]) addPoll(pk, PollState.Ongoing)
    addPoll(4, PollState.Ongoing) // Not a voter
  })

  test('is the first one, without a current poll', () => {
    expect(nextAfter()).toBe(1)
  })

  test('comes after the current one, and starts over at the end', () => {
    expect(nextAfter(1)).toBe(2)
    expect(nextAfter(2)).toBe(3)
    expect(nextAfter(3)).toBe(1)
  })

  test('skips those that are voted in or closed', () => {
    send('vote.changed', { pk: 1, poll: 2 })
    expect(nextAfter(1)).toBe(3)
    addPoll(3, PollState.Closed)
    expect(nextAfter(2)).toBe(1)
    send('vote.changed', { pk: 2, poll: 1 })
    expect(nextAfter(2)).toBeUndefined()
  })

  test('is in the same meeting', () => {
    expect(usePollStore().getNextUnvotedPoll(2)).toBeUndefined()
  })
})

test('a status that arrives late does not lower the vote count', () => {
  const { getPollStatus } = usePollStore()
  const status = (voted: number) => ({ pk: 1, voted, total: 10 })
  send('poll.status', status(3))
  send('poll.status', status(5))
  send('poll.status', status(4))
  expect(getPollStatus(1)).toEqual(status(5))
  expect(getPollStatus(2)).toBeUndefined()
})

test('polls are removed along with their agenda item', () => {
  const { getPoll } = usePollStore()
  addPoll(1, PollState.Ongoing)
  addPoll(2, PollState.Private)
  addPoll(3, PollState.Ongoing, 2)
  agendaDeletedEvent.emit(1)
  expect([1, 2, 3].map((pk) => getPoll(pk)?.pk)).toEqual([
    undefined,
    undefined,
    3
  ])
})
