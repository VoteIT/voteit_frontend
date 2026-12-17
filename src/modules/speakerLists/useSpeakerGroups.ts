import { enumerate, groupby, map } from 'itertools'
import { computed, MaybeRefOrGetter, toValue } from 'vue'
import { ComposerTranslation } from 'vue-i18n'

import useMeetingId from '../meetings/useMeetingId'

import { Speaker, SpeakerSystem } from './types'
import systemMethods from './systemMethods'
import useSpeakerList from './useSpeakerList'
import useSpeakerAnnotations from './useSpeakerAnnotations'
import useSpeakerStore from './useSpeakerStore'

export default function useSpeakerGroups(
  listId: MaybeRefOrGetter<number | null>,
  t: ComposerTranslation
) {
  const { getCurrent } = useSpeakerStore()
  const { speakerSystem, speakerQueue } = useSpeakerList(listId)
  const { annotateSpeaker } = useSpeakerAnnotations(useMeetingId(), t)

  /**
   * Creates a key function to be used by itertools.groupby to create speakerGroups.
   * systemMethods is a half-baked plugin architecture, to be extended at a later point.
   */
  function getGroupKeyFn(system: SpeakerSystem, listId: number) {
    const safePositions = system.safe_positions ?? 0
    const methodKeyFn = systemMethods[system.method_name].getGroupKeyFn(
      t,
      system.settings,
      listId
    )
    return ([position, speaker]: [number, Speaker]) => {
      // Safe positions first, then system method logic.
      return position <= safePositions
        ? t('speaker.lockedPositions')
        : methodKeyFn(speaker)
    }
  }

  const currentSpeaker = computed(() => {
    const list = toValue(listId)
    if (!list) return
    const speaker = getCurrent(list)
    if (speaker) return annotateSpeaker(speaker)
  })

  /**
   * Speaker groups
   * @example
   * [
   *   { title: 'Safe positions', queue: [1] },
   *   { title: 'List 1': queue: [2, 3] },
   *   { title: 'List 2': queue: [4] }
   * ]
   */
  const speakerGroups = computed(() => {
    const list = toValue(listId)
    if (!speakerSystem.value || !list) return []
    return map(
      groupby(
        enumerate(speakerQueue.value, 1), // Start at position 1
        getGroupKeyFn(speakerSystem.value, list) // Create a key function
      ),
      ([title, posUsers]) => ({
        title, // groupby key is title
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        queue: map(posUsers, ([_, speaker]) => annotateSpeaker(speaker))
      })
    ) // Deconstruct enumeration into an array of speakers
  })

  return {
    currentSpeaker,
    speakerGroups
  }
}
