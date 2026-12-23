import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'

// First, since it and ContentType import each other
import '@/composables/useContextRoles'
import { socket } from '@/socket'

import { voteType } from './contentTypes'
import { Poll } from './types'
import usePollStore from './usePollStore'

// pks of the polls that the user is a voter in
const { votable } = vi.hoisted(() => ({ votable: [1, 2, 3, 5] }))
vi.mock('../auth/useAuthStore', () => ({ default: () => ({}) }))
vi.mock('./rules', () => ({
  canVote: ({ pk }: Poll) => votable.includes(pk)
}))

beforeEach(() => setActivePinia(createPinia()))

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
