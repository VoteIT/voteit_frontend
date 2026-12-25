import { beforeEach, expect, test, vi } from 'vitest'
import { shallowReactive } from 'vue'

import { currentLocale } from '@/utils/locales'

import type { IMeetingRoom } from './types'
import useRooms from './useRooms'

const rooms = shallowReactive(new Map<number, IMeetingRoom>())

vi.mock('../speakerLists/rules', () => ({ isSystemModerator: vi.fn() }))
vi.mock('../speakerLists/useSpeakerStore', () => ({
  default: () => ({ getSpeakerSystems: () => [] })
}))
vi.mock('./useRoomStore', () => ({
  default: () => ({
    filterRooms: (predicate: (room: IMeetingRoom) => boolean) =>
      [...rooms.values()].filter(predicate)
  })
}))

const MEETING = 1

function setRooms(...titles: string[]) {
  for (const title of titles) {
    const pk = rooms.size + 1
    rooms.set(pk, { pk, meeting: MEETING, title } as IMeetingRoom)
  }
}

const { meetingRooms } = useRooms(MEETING)
const titles = () => meetingRooms.value.map((r) => r.title)

beforeEach(() => {
  rooms.clear()
  currentLocale.value = 'en'
})

test('rooms are those of the meeting', () => {
  setRooms('Main hall')
  rooms.set(99, { pk: 99, meeting: 2, title: 'Elsewhere' } as IMeetingRoom)
  expect(titles()).toEqual(['Main hall'])
})

test('rooms have numbers in number order, ignoring case', () => {
  setRooms('Room 10', 'room 2', 'Room 1')
  expect(titles()).toEqual(['Room 1', 'room 2', 'Room 10'])
})

test('rooms follow the alphabet of the language, also when it changes', () => {
  setRooms('Zebra', 'Ängen')
  expect(titles()).toEqual(['Ängen', 'Zebra'])
  currentLocale.value = 'sv'
  expect(titles()).toEqual(['Zebra', 'Ängen'])
})
