import { computed, MaybeRefOrGetter, Ref } from 'vue'
import { useTitle } from '@vueuse/core'
import useMeeting from './useMeeting'

export default function useMeetingTitle(
  meetingId: MaybeRefOrGetter<number>,
  title: string | Ref<string>
) {
  const { meeting } = useMeeting(meetingId)
  useTitle(
    computed(
      () =>
        `${typeof title === 'string' ? title : title.value} | ${
          meeting.value?.title ?? ''
        }`
    )
  )
}
