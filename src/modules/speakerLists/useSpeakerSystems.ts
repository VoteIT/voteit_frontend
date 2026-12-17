import { computed, MaybeRefOrGetter, toValue } from 'vue'
import { isSystemModerator } from './rules'
import { SpeakerSystemState } from './types'
import useSpeakerStore from './useSpeakerStore'

export default function useSpeakerSystems(meeting: MaybeRefOrGetter<number>) {
  const { getSpeakerSystems } = useSpeakerStore()

  const activeSpeakerSystems = computed(() =>
    getSpeakerSystems(
      toValue(meeting),
      (system) => system.state === SpeakerSystemState.Active
    )
  )
  const allSpeakerSystems = computed(() => getSpeakerSystems(toValue(meeting)))
  const hasSpeakerSystems = computed(() => !!allSpeakerSystems.value.length)
  const managingSpeakerSystems = computed(() =>
    getSpeakerSystems(toValue(meeting), (system) => !!isSystemModerator(system))
  )

  return {
    activeSpeakerSystems,
    allSpeakerSystems,
    hasSpeakerSystems,
    managingSpeakerSystems
  }
}
