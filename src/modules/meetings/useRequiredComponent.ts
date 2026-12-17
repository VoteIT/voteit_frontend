import { computed, MaybeRefOrGetter } from 'vue'

import useMeeting from './useMeeting'
import { isActiveMeeting } from './rules'
import type { Meeting } from './types'
import useMeetingComponent, { getMeetingComponent } from './useMeetingComponent'

/**
 * Whether the meeting dialect requires a component, in an active meeting
 */
function isComponentRequired(meeting: Meeting, componentName: string) {
  return (
    isActiveMeeting(meeting) &&
    (meeting.dialect?.configure_components || []).some(
      ({ name }) => name === componentName
    )
  )
}

/**
 * Whether the meeting dialect requires a component that is turned off
 */
export function isRequiredComponentOff(
  meeting: Meeting,
  componentName: string
) {
  return (
    isComponentRequired(meeting, componentName) &&
    !getMeetingComponent(meeting.pk, componentName)?.enabled
  )
}

/**
 * Whether the meeting dialect blocks or requires a component, and whether a
 * required component is turned off.
 */
export default function useRequiredComponent(
  meetingId: MaybeRefOrGetter<number>,
  componentName: string
) {
  const { meeting } = useMeeting(meetingId)
  const isBlocked = computed(
    () => !!meeting.value?.dialect?.block_components?.includes(componentName)
  )
  const isRequired = computed(
    () => !!meeting.value && isComponentRequired(meeting.value, componentName)
  )
  const meetingComponent = useMeetingComponent(meetingId, componentName)
  const warnRequired = computed(
    () => !meetingComponent.componentActive.value && isRequired.value
  )
  return { ...meetingComponent, isBlocked, isRequired, warnRequired }
}
