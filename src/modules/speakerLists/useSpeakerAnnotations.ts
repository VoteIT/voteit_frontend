import { computed, MaybeRefOrGetter, toValue } from 'vue'
import { ComposerTranslation } from 'vue-i18n'

import { speakerAnnotationRegistry } from './registry'

export default function useSpeakerAnnotations(
  meeting: MaybeRefOrGetter<number>,
  t: ComposerTranslation
) {
  const speakerAnnotator = computed(() =>
    speakerAnnotationRegistry.getAnnotator(toValue(meeting), t)
  )
  function annotateSpeaker<T extends { user: number }>(speaker: T) {
    return {
      ...speaker,
      annotations: [...speakerAnnotator.value(speaker.user)]
    }
  }

  return {
    annotateSpeaker
  }
}
