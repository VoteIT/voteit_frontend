import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'

// First, since it and ContentType import each other
import '@/composables/useContextRoles'
import { socket } from '@/socket'

import useAuthStore from '../auth/useAuthStore'
import useProposalStore from '../proposals/useProposalStore'
import { roomType } from './contentTypes'
import type { IMeetingRoom } from './types'
import useRoom from './useRoom'
import useRoomStore from './useRoomStore'

vi.mock('../polls/usePoll', () => ({ default: () => ({}) }))

const ROOM = 1
const USER = 7

const action = vi.spyOn(roomType.api, 'action')

const room: IMeetingRoom = {
  pk: ROOM,
  open: true,
  agenda_item: null,
  handler: USER,
  meeting: 1,
  poll: null,
  send_sls: false,
  send_proposals: true,
  show_ballot: false,
  show_time: false,
  title: 'Hall',
  token: null
}

async function receiveRoom(values: Partial<IMeetingRoom> = {}) {
  socket.receive({ action: 'room.changed', payload: { ...room, ...values } })
  await nextTick()
}

async function receiveHighlight(token: string | null, highlighted = [1]) {
  socket.receive({
    action: 'room.highlighted',
    payload: { pk: ROOM, highlighted, token }
  })
  await nextTick()
}

/** Take control of the room, and return the token it was done with */
async function takeRoom(pk = ROOM) {
  action.mockResolvedValueOnce({})
  await useRoomStore().handleRoom(pk, {})
  await nextTick()
  return (action.mock.lastCall![2] as { token: string }).token
}

beforeEach(async () => {
  sessionStorage.clear()
  action.mockReset()
  setActivePinia(createPinia())
  useRoomStore()
  await receiveRoom()
})

describe('handleRoom', () => {
  test('keeps the token for the next request', async () => {
    const { hasRoomToken } = useRoomStore()
    expect(hasRoomToken(ROOM)).toBe(false)
    const token = await takeRoom()
    expect(token).toBeTruthy()
    expect(hasRoomToken(ROOM)).toBe(true)
    expect(await takeRoom()).toBe(token)
  })

  test('saves no token when the request fails', async () => {
    const { handleRoom, hasRoomToken } = useRoomStore()
    const error = new Error('Failed')
    action.mockRejectedValueOnce(error)
    await expect(handleRoom(ROOM, {})).rejects.toBe(error)
    expect(hasRoomToken(ROOM)).toBe(false)
  })

  test('sends the values, and updates the room from the response', async () => {
    const { getHighlighted, getRoom, handleRoom } = useRoomStore()
    const before = getRoom(ROOM)
    action.mockResolvedValueOnce({ agenda_item: 5, highlighted: [3, 2] })
    await handleRoom(ROOM, { agenda_item: 5 })
    expect(action).toHaveBeenCalledWith(
      'handle',
      ROOM,
      { agenda_item: 5, token: expect.any(String) },
      { method: 'patch' }
    )
    expect(getRoom(ROOM)).toEqual({ ...room, agenda_item: 5 })
    expect(getRoom(ROOM)).not.toBe(before)
    expect(getHighlighted(ROOM)).toEqual([3, 2])
  })

  test('adds no room that is not loaded', async () => {
    await takeRoom(99)
    expect(useRoomStore().getRoom(99)).toBeUndefined()
  })
})

test('handleSpeaker updates the room from the response', async () => {
  const { getRoom, handleSpeaker } = useRoomStore()
  const before = getRoom(ROOM)
  action.mockResolvedValueOnce({ send_sls: true })
  await handleSpeaker(ROOM, { send_sls: true })
  expect(action).toHaveBeenCalledWith(
    'handle-speaker',
    ROOM,
    { send_sls: true },
    { method: 'patch' }
  )
  expect(getRoom(ROOM)).toEqual({ ...room, send_sls: true })
  expect(getRoom(ROOM)).not.toBe(before)
})

describe('the room token', () => {
  test.each([
    ['room update', (token: string | null) => receiveRoom({ token })],
    ['highlight', (token: string | null) => receiveHighlight(token)]
  ])('is lost on a %s with the token of another', async (_, receive) => {
    const { hasRoomToken } = useRoomStore()
    const token = await takeRoom()
    await receive(token)
    expect(hasRoomToken(ROOM)).toBe(true)
    await receive(null)
    expect(hasRoomToken(ROOM)).toBe(true)
    await receive('other')
    expect(hasRoomToken(ROOM)).toBe(false)
  })

  test('is not affected by other rooms', async () => {
    const { hasRoomToken } = useRoomStore()
    await takeRoom()
    await takeRoom(2)
    await receiveRoom({ pk: 2, token: 'other' })
    expect(hasRoomToken(2)).toBe(false)
    expect(hasRoomToken(ROOM)).toBe(true)
  })
})

describe('useRoom', () => {
  beforeEach(() => {
    useAuthStore().user = { pk: USER } as never
  })

  test('the user broadcasts with the token, in this tab only', async () => {
    const { isBroadcaster, isBroadcasting } = useRoom(ROOM)
    expect(isBroadcaster.value).toBe(true)
    expect(isBroadcasting.value).toBe(false)
    await takeRoom()
    expect(isBroadcasting.value).toBe(true)
    await receiveRoom({ token: 'other' })
    expect(isBroadcaster.value).toBe(true)
    expect(isBroadcasting.value).toBe(false)
  })

  test.each<[string, Partial<IMeetingRoom>, boolean]>([
    ['the room is closed', { open: false }, false],
    ['proposals are not sent', { send_proposals: false }, false],
    ['someone else is the handler', { handler: 8 }, true]
  ])('the user does not broadcast when %s', async (_, values, broadcast) => {
    const { hasBroadcast, isBroadcaster, isBroadcasting } = useRoom(ROOM)
    await takeRoom()
    await receiveRoom(values)
    expect(hasBroadcast.value).toBe(broadcast)
    expect(isBroadcaster.value).toBe(false)
    expect(isBroadcasting.value).toBe(false)
  })

  test('nobody broadcasts in a room that is not loaded', () => {
    const { hasBroadcast, isBroadcaster } = useRoom(99)
    expect(hasBroadcast.value).toBe(false)
    expect(isBroadcaster.value).toBe(false)
  })

  test('highlighted proposals come in order, without missing ones', async () => {
    useProposalStore()
    const { highlightedProposals } = useRoom(ROOM)
    expect(highlightedProposals.value).toEqual([])
    for (const pk of [1, 2, 3])
      socket.receive({
        action: 'proposal.changed',
        payload: { pk, agenda_item: 1, m: 1 }
      })
    await receiveHighlight(null, [3, 99, 1])
    expect(highlightedProposals.value.map((p) => p.pk)).toEqual([3, 1])
  })
})
