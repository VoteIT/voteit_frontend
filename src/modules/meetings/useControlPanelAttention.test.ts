import { ref } from 'vue'
import { expect, test, vi } from 'vitest'

import type { Meeting } from './types'

const canChange = ref(true)
vi.mock('./rules', () => ({
  canChangeMeeting: () => canChange.value
}))
vi.mock('./useMeetingStore', () => ({
  default: () => ({
    getMeeting: (pk: number) => ({ pk }) as Meeting
  })
}))
const componentOff = ref(false)
vi.mock('./useRequiredComponent', () => ({
  isRequiredComponentOff: (_meeting: Meeting, name: string) =>
    name === 'some_component' && componentOff.value
}))
// Keep the real panels out, so only the ones registered here are counted
vi.mock('./controlPanels', () => ({}))

import { meetingSettingsPlugins } from './registry'
import useControlPanelAttention from './useControlPanelAttention'

const needsCheck = ref(false)
const bAttention = vi.fn(
  (meeting: Meeting) => meeting.pk === 1 && needsCheck.value
)

meetingSettingsPlugins.register({
  id: 'b',
  icon: 'mdi-b',
  getTitle: () => 'B panel',
  requiresAttention: bAttention
})
meetingSettingsPlugins.register({
  id: 'a',
  icon: 'mdi-a',
  getTitle: () => 'A panel'
})
meetingSettingsPlugins.register({
  id: 'some_component',
  icon: 'mdi-d',
  getTitle: () => 'D panel'
})
meetingSettingsPlugins.register({
  id: 'inactive',
  checkActive: () => false,
  icon: 'mdi-c',
  getTitle: () => 'C panel',
  requiresAttention: () => true
})

test('follows active panels requiring attention', () => {
  const { hasAttention, requiresAttention } = useControlPanelAttention(1)
  expect(hasAttention.value).toBe(false)
  expect(requiresAttention('inactive')).toBe(false)

  needsCheck.value = true
  expect(hasAttention.value).toBe(true)
  expect(requiresAttention('b')).toBe(true)
  expect(requiresAttention('a')).toBe(false)

  needsCheck.value = false
  expect(hasAttention.value).toBe(false)
})

test('requires attention when a required component is off', () => {
  const { hasAttention, requiresAttention } = useControlPanelAttention(1)
  componentOff.value = true
  expect(requiresAttention('some_component')).toBe(true)
  expect(hasAttention.value).toBe(true)
  componentOff.value = false
  expect(hasAttention.value).toBe(false)
})

test('shows no attention to those who cannot change the meeting', () => {
  const { hasAttention } = useControlPanelAttention(1)
  needsCheck.value = true
  canChange.value = false
  expect(hasAttention.value).toBe(false)
  canChange.value = true
  expect(hasAttention.value).toBe(true)
  needsCheck.value = false
})

test('follows the meeting', () => {
  const meetingId = ref(1)
  const { requiresAttention } = useControlPanelAttention(meetingId)
  needsCheck.value = true
  expect(requiresAttention('b')).toBe(true)
  meetingId.value = 2
  expect(requiresAttention('b')).toBe(false)
  expect(bAttention).toHaveBeenLastCalledWith({ pk: 2 })
  needsCheck.value = false
})
