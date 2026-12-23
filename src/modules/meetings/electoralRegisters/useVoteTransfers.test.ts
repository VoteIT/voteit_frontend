import { beforeEach, describe, expect, test, vi } from 'vitest'
import { shallowRef } from 'vue'

import type { GroupMembership, GroupRole, IVoteTransfer } from '../types'
import useVoteTransfers from './useVoteTransfers'

const { api, store } = vi.hoisted(() => ({
  api: { add: vi.fn(), delete: vi.fn(), patch: vi.fn() },
  // The map that's updated over the socket
  store: { transfers: new Map<number, IVoteTransfer>() }
}))
const members = shallowRef<GroupMembership[]>([])
const roles = shallowRef<Pick<GroupRole, 'pk' | 'role_id'>[]>([])

vi.mock('../contentTypes', () => ({
  voteTransferType: {
    api,
    updateMap: (map: Map<number, IVoteTransfer>) => (store.transfers = map)
  }
}))
vi.mock('../useMeetingGroups', () => ({
  default: () => ({ allGroupMembers: members, groupRoles: roles })
}))

const [MAIN, SUBST, OTHER] = [1, 2, 3]

function member(user: number, role: number | null, meeting_group = 1) {
  return { m: 1, meeting_group, pk: 0, role, user, votes: null }
}
function addTransfer(pk: number, source: number, target: number, meeting = 1) {
  store.transfers.set(pk, { pk, meeting, source, target })
}

beforeEach(() => {
  store.transfers.clear()
  members.value = []
  roles.value = [
    { pk: MAIN, role_id: 'main' },
    { pk: SUBST, role_id: 'substitute' },
    { pk: OTHER, role_id: 'other' }
  ]
})

describe('who can receive a vote', () => {
  test('only substitutes', () => {
    members.value = [
      member(10, MAIN),
      member(20, SUBST),
      member(30, OTHER),
      member(40, null)
    ]
    const { canRecieveVote } = useVoteTransfers(1)
    expect([10, 20, 30, 40, 50].filter(canRecieveVote)).toEqual([20])
  })

  test('not substitutes who have a vote of their own in another group', () => {
    members.value = [member(20, SUBST, 1), member(20, MAIN, 2)]
    expect(useVoteTransfers(1).canRecieveVote(20)).toBe(false)
  })

  test('not those who already received one, until it is taken back', () => {
    members.value = [member(10, MAIN), member(20, SUBST)]
    const { canRecieveVote } = useVoteTransfers(1)
    addTransfer(1, 10, 20)
    expect(canRecieveVote(20)).toBe(false)
    store.transfers.delete(1)
    expect(canRecieveVote(20)).toBe(true)
  })

  test('transfers in other meetings do not matter', () => {
    members.value = [member(20, SUBST)]
    addTransfer(1, 10, 20, 2)
    expect(useVoteTransfers(1).canRecieveVote(20)).toBe(true)
  })
})

test('members have a vote role as main or substitute', () => {
  const { hasMainRole, hasSubstRole, hasVoteRole } = useVoteTransfers(1)
  const check = (role: number | null) => {
    const gm = member(1, role)
    return [hasMainRole(gm), hasSubstRole(gm), hasVoteRole(gm)]
  }
  expect(check(MAIN)).toEqual([true, false, true])
  expect(check(SUBST)).toEqual([false, true, true])
  expect(check(OTHER)).toEqual([false, false, false])
  expect(check(null)).toEqual([false, false, false])
})

test('nobody has a vote role when the meeting has no such roles', () => {
  roles.value = []
  expect(useVoteTransfers(1).hasVoteRole(member(1, null))).toBe(false)
})

test('gets transfers where both users match', () => {
  addTransfer(1, 10, 20)
  addTransfer(2, 11, 21)
  addTransfer(3, 10, 21, 2) // Other meeting
  const { getForUsers, voteTransfers } = useVoteTransfers(1)
  expect(voteTransfers.value.map((t) => t.pk)).toEqual([1, 2])
  expect(getForUsers([10, 11], [20, 21]).map((t) => t.pk)).toEqual([1, 2])
  expect(getForUsers([10], [20, 21]).map((t) => t.pk)).toEqual([1])
  expect(getForUsers([10], [21])).toEqual([])
})

test('transfers votes in the current meeting', () => {
  const meeting = shallowRef(1)
  const transfers = useVoteTransfers(meeting)
  meeting.value = 2
  transfers.api.add(10, 20)
  expect(api.add).toHaveBeenCalledWith({ meeting: 2, source: 10, target: 20 })
  transfers.api.update(5, 21)
  expect(api.patch).toHaveBeenCalledWith(5, { target: 21 })
  transfers.api.delete(5)
  expect(api.delete).toHaveBeenCalledWith(5)
})
