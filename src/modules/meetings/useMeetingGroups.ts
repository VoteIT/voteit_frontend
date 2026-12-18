import { computed, MaybeRefOrGetter, toValue } from 'vue'

import type { Predicate } from 'itertools'
import useGroupStore from './useGroupStore'
import { GroupMembership, MeetingGroup } from './types'
import { canChangeMeeting, isModerator } from './rules'
import useMeetingStore from './useMeetingStore'

export default function useMeetingGroups(meetingId: MaybeRefOrGetter<number>) {
  const groupStore = useGroupStore()
  const { getMeeting } = useMeetingStore()

  const postAsGroups = computed(() =>
    groupStore.getPostAsGroups(
      toValue(meetingId),
      !!isModerator(toValue(meetingId))
    )
  )

  return {
    allGroupMembers: computed(() =>
      groupStore.getAllGroupMembers(toValue(meetingId))
    ),
    canChangeMeeting: computed(() => {
      const meeting = getMeeting(toValue(meetingId))
      return meeting ? canChangeMeeting(meeting) : false
    }),
    canPostAs: computed(
      () => isModerator(toValue(meetingId)) || postAsGroups.value.length > 0
    ),
    groupRoles: computed(() => [
      ...groupStore.getGroupRoles(toValue(meetingId))
    ]),
    meetingGroups: computed(() =>
      groupStore.filterGroups((g) => g.meeting === toValue(meetingId))
    ),
    memberCount: computed(() => groupStore.getMemberCount(toValue(meetingId))),
    postAsGroups,
    voteCount: computed(() => groupStore.getVoteCount(toValue(meetingId))),
    userGroups: computed(() => groupStore.getUserGroups(toValue(meetingId))),
    filterGroups(
      predicate: Predicate<
        MeetingGroup & { memberships: GroupMembership[]; members: number[] }
      >
    ) {
      return groupStore.filterGroups(
        (g, i) => g.meeting === toValue(meetingId) && predicate(g, i)
      )
    }
  }
}
