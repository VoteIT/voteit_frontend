import { computed, MaybeRefOrGetter, toValue } from 'vue'

import { meetingSettingsPlugins } from './registry'
import { canChangeMeeting } from './rules'
import { isRequiredComponentOff } from './useRequiredComponent'
import useMeetingStore from './useMeetingStore'
import './controlPanels'

/**
 * Which meeting control panels require attention, for those who can change
 * the meeting.
 */
export default function useControlPanelAttention(
  meetingId: MaybeRefOrGetter<number>
) {
  const { getMeeting } = useMeetingStore()

  const attentionIds = computed(() => {
    const meeting = getMeeting(toValue(meetingId))
    if (!meeting || !canChangeMeeting(meeting)) return new Set<string>()
    return new Set(
      meetingSettingsPlugins
        .getActivePlugins(meeting)
        .filter((p) =>
          p.requiresAttention
            ? p.requiresAttention(meeting)
            : // Panels for meeting components have the component name as id
              isRequiredComponentOff(meeting, p.id)
        )
        .map((p) => p.id)
    )
  })

  function requiresAttention(id: string) {
    return attentionIds.value.has(id)
  }

  const hasAttention = computed(() => attentionIds.value.size > 0)

  return { attentionIds, hasAttention, requiresAttention }
}
