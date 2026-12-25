import { orderBy } from '@/utils'
import {
  computed,
  MaybeRefOrGetter,
  Ref,
  shallowReactive,
  shallowRef,
  toValue,
  watch
} from 'vue'
import { speakerHistoryType } from './contentTypes'
import { SpeakerHistory } from './types'

const speakerHistory = shallowReactive(new Map<string, SpeakerHistory[]>())

export default function useSpeakerHistory(
  meeting: MaybeRefOrGetter<number>,
  speakerSystem: Ref<number | undefined>
) {
  const key = computed(() => {
    const meetingId = toValue(meeting)
    return speakerSystem.value
      ? `${meetingId}/${speakerSystem.value}`
      : String(meetingId)
  })
  const history = computed(() => speakerHistory.get(key.value))
  /** The last fetch failed. There may still be history from an earlier one. */
  const failed = shallowRef(false)

  watch(
    key,
    async (fetchKey) => {
      failed.value = false
      try {
        const data = await speakerHistoryType.api.list({
          meeting: toValue(meeting),
          speaker_system: speakerSystem.value
        })
        speakerHistory.set(fetchKey, orderBy(data, 'seconds_spoken', 'desc'))
      } catch (e) {
        // Loaded on watch, so left to the view to show
        console.warn(e)
        if (fetchKey === key.value) failed.value = true
      }
    },
    { immediate: true }
  )

  return {
    failed,
    history
  }
}
