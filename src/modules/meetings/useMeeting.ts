import { Predicate } from 'itertools'
import { computed, MaybeRefOrGetter, shallowReactive, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouteLocationRaw, useRouter } from 'vue-router'

import useAuthStore from '../auth/useAuthStore'

import { Author, MeetingRole } from './types'
import * as rules from './rules'
import { meetingType } from './contentTypes'
import { translateMeetingRole } from './utils'
import useMeetingStore from './useMeetingStore'
import { slugify } from '@/utils'

const postAsStore = shallowReactive(new Map<number, Author>())

export default function useMeeting(meetingId: MaybeRefOrGetter<number>) {
  const authStore = useAuthStore()
  const { getMeeting } = useMeetingStore()
  const router = useRouter()
  const meetingRoles = meetingType.useContextRoles()
  const { t } = useI18n()

  const roleItems = computed(() => {
    return Object.values(MeetingRole).map((value) => ({
      value,
      title: translateMeetingRole(value, t)
    }))
  })

  function getRoleLabels(predicate: Predicate<MeetingRole> = () => true) {
    return Object.fromEntries(
      Object.values(MeetingRole)
        .filter(predicate)
        .map((role) => [role, translateMeetingRole(role, t)])
    )
  }

  const roleLabels = computed(() => getRoleLabels())
  const roleLabelsEditable = computed(() =>
    getRoleLabels((role) => !meetingDialect.value?.block_roles?.includes(role))
  )
  const _meetingId = computed(() => toValue(meetingId))
  const meeting = computed(() => getMeeting(_meetingId.value))
  const meetingDialect = computed(() => meeting.value?.dialect)
  const meetingRoute = computed(() => ({
    name: 'meeting',
    params: {
      id: _meetingId.value,
      slug: slugify(meeting.value?.title ?? '')
    }
  }))

  function getUrl(route: RouteLocationRaw) {
    return location.origin + router.resolve(route).href
  }
  const meetingUrl = computed(() => getUrl(meetingRoute.value))
  const meetingJoinUrl = computed(() => getUrl({ name: 'meeting:join' }))

  const userRoles = computed(
    () =>
      meetingRoles.getUserRoles(_meetingId.value) as
        | Set<MeetingRole>
        | undefined
  )
  function hasRole(role: MeetingRole, user?: number) {
    return meetingRoles.hasRole(_meetingId.value, role, user)
  }

  /**
   * Remember post_as for this meeting (memory only)
   */
  const postAs = computed({
    get() {
      return (
        postAsStore.get(_meetingId.value) ??
        ({ author: authStore.user?.pk } as Author)
      )
    },
    set(author) {
      postAsStore.set(_meetingId.value, author)
    }
  })

  return {
    canChange: computed(() => rules.canChangeMeeting(meeting.value)),
    canChangeRoles: computed(
      () => meeting.value && rules.canChangeRolesMeeting(meeting.value)
    ),
    canAddMeetingInvite: computed(
      () => meeting.value && rules.canAddMeetingInvite(meeting.value)
    ),
    canViewMeeting: computed(() => rules.canViewMeeting(meeting.value)),
    canViewMeetingInvite: computed(
      () => meeting.value && rules.canViewMeetingInvite(meeting.value)
    ),
    isFinishedMeeting: computed(() => rules.isFinishedMeeting(meeting.value)),
    isActiveMeeting: computed(() => rules.isActiveMeeting(meeting.value)),
    isOngoingMeeting: computed(() => rules.isOngoingMeeting(meeting.value)),
    isModerator: computed(() => rules.isModerator(meeting.value)),
    meeting,
    meetingDialect,
    meetingJoinUrl,
    meetingRoute,
    meetingUrl,
    postAs,
    roleItems,
    roleLabels,
    roleLabelsEditable,
    userRoles,
    getRoleLabels,
    hasRole
  }
}
