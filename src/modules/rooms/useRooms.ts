import { computed, MaybeRefOrGetter, toValue } from 'vue'

import { SpeakerSystemState } from '../speakerLists/types'
import { isSystemModerator } from '../speakerLists/rules'
import useSpeakerStore from '../speakerLists/useSpeakerStore'
import useRoomStore from './useRoomStore'

export default function useRooms(meeting: MaybeRefOrGetter<number>) {
  const store = useRoomStore()
  const { getSpeakerSystems } = useSpeakerStore()

  const meetingRooms = computed(() =>
    store.filterRooms((r) => r.meeting === toValue(meeting))
  )

  const activeSpeakerSystems = computed(() =>
    getSpeakerSystems(
      toValue(meeting),
      (system) => system.state === SpeakerSystemState.Active
    )
  )
  const allSpeakerSystems = computed(() => getSpeakerSystems(toValue(meeting)))
  const managingSpeakerSystems = computed(() =>
    getSpeakerSystems(
      toValue(meeting),
      (system) =>
        system.state === SpeakerSystemState.Active &&
        !!isSystemModerator(system)
    )
  )

  return {
    activeSpeakerSystems,
    allSpeakerSystems,
    managingSpeakerSystems,
    meetingRooms
  }
}
