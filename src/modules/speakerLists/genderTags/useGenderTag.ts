import { computed, MaybeRef, MaybeRefOrGetter, unref } from 'vue'

import useParticipantTags from '@/modules/meetings/participantTags/useParticipantTags'
import { GenderTag } from './types'

export default function useGenderTag(
  meeting: MaybeRefOrGetter<number>,
  user: MaybeRef<number | undefined>
) {
  const { getUserTags } = useParticipantTags(meeting)

  return computed(() => {
    const u = unref(user)
    if (u) return getUserTags(u, 'gen').at(0)?.split(':')[1] as GenderTag
  })
}
