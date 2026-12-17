import { computed, MaybeRefOrGetter, ref, shallowReactive, toValue, watch } from 'vue'

import { minTime } from '@/utils'
import useAuthStore from '../auth/useAuthStore'
import { onMeetingLeave } from '../meetings/channels'
import useMeetingComponent from '../meetings/useMeetingComponent'

import { activeUserType } from './contentTypes'

interface ActiveUsersMsg {
  meeting: number
  users: number[]
}

const meetingActiveUsers = shallowReactive(new Map<number, number[]>())
activeUserType
  .on<ActiveUsersMsg>('all', (msg) => {
    // FIXME get meeting
    meetingActiveUsers.set(msg.meeting, msg.users)
  })
  .onChanged((msg) => {
    const active = meetingActiveUsers.get(msg.meeting) || []
    meetingActiveUsers.set(
      msg.meeting,
      msg.active
        ? [...active, msg.user]
        : active.filter((pk) => pk !== msg.user)
    )
  })

// Drop list of active users when leaving meeting
onMeetingLeave((pk) => {
  meetingActiveUsers.delete(pk)
})

const dismissedMeetings = shallowReactive(new Set<number>())

export default function useActive(meetingId: MaybeRefOrGetter<number>) {
  const authStore = useAuthStore()
  const { componentActive } = useMeetingComponent(meetingId, 'active_users')

  // If Active component if switched on/off, clear dismissed status.
  watch(componentActive, () => dismissedMeetings.delete(toValue(meetingId)))

  function checkActive(user: number) {
    return !!meetingActiveUsers.get(toValue(meetingId))?.includes(user)
  }

  const isActive = computed({
    get() {
      if (!authStore.user) return false
      return checkActive(authStore.user.pk)
    },
    set(value) {
      setActive(value)
    }
  })

  const isDismissed = computed(() => dismissedMeetings.has(toValue(meetingId)))
  const isBusy = ref(false)

  async function setActive(active: boolean) {
    if (!authStore.user)
      throw new Error('Must have authenticated user to set active')
    isBusy.value = true
    await minTime(
      activeUserType.api.action('active', toValue(meetingId), { active }),
      2_000
    )
    isBusy.value = false
  }

  function dismiss() {
    dismissedMeetings.add(toValue(meetingId))
  }

  return {
    activeUserIds: computed(
      () => meetingActiveUsers.get(toValue(meetingId)) || []
    ),
    componentActive,
    isActive,
    isBusy,
    isDismissed,
    dismiss,
    checkActive,
    setActive
  }
}
