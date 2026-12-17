import { computed, effectScope, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vitest'

const canChange = ref(true)
vi.mock('./useMeeting', () => ({
  default: () => ({
    canChange,
    meeting: computed(() => ({ pk: 1 }))
  })
}))
const componentOff = ref(false)
vi.mock('./useRequiredComponent', () => ({
  default: (_meetingId: unknown, name: string) => ({
    warnRequired: name === 'some_component' ? componentOff : ref(false)
  })
}))
// Keep the real panels out, so only the ones registered here are counted
vi.mock('./controlPanels', () => ({}))

import { meetingSettingsPlugins } from './registry'
import useControlPanelAttention from './useControlPanelAttention'

const needsCheck = ref(false)
const useBAttention = vi.fn(() => needsCheck)
const inactiveAttention = ref(true)

meetingSettingsPlugins.register({
  id: 'b',
  icon: 'mdi-b',
  getTitle: () => 'B panel',
  useRequiresAttention: useBAttention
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
  useRequiresAttention: () => inactiveAttention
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

test('runs the attention composables once per meeting, and follows the meeting', async () => {
  useBAttention.mockClear()
  const meetingId = ref(10)
  const scope = effectScope()
  scope.run(() => {
    useControlPanelAttention(meetingId)
    useControlPanelAttention(10)
  })
  expect(useBAttention).toHaveBeenCalledTimes(1)

  meetingId.value = 11
  await nextTick()
  expect(useBAttention).toHaveBeenCalledTimes(2)
  scope.stop()
})

test("stops a meeting's instance when its last user goes", () => {
  useBAttention.mockClear()
  const first = effectScope()
  const second = effectScope()
  first.run(() => useControlPanelAttention(20))
  second.run(() => useControlPanelAttention(20))
  first.stop()
  second.run(() => useControlPanelAttention(20))
  expect(useBAttention).toHaveBeenCalledTimes(1)

  second.stop()
  const third = effectScope()
  third.run(() => useControlPanelAttention(20))
  expect(useBAttention).toHaveBeenCalledTimes(2)
  third.stop()
})
