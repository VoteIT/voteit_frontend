import { computed, MaybeRefOrGetter, toValue } from 'vue'

import useAuthStore from '../auth/useAuthStore'

import { isQueuedSpeaker } from './types'
import { speakerListType } from './contentTypes'
import { canEnterList, canLeaveList, canStartSpeaker } from './rules'
import useSpeakerStore from './useSpeakerStore'

export default function useSpeakerList(listId: MaybeRefOrGetter<number | null>) {
  const authStore = useAuthStore()
  const {
    getCurrent,
    getHistory,
    getSpeakerList,
    getRoomSpeakerSystem,
    speakerApi,
    userToSpeaker
  } = useSpeakerStore()

  const speakerHistory = computed(() => {
    const list = toValue(listId)
    if (!list) throw new Error('Speaker history requires list value')
    return getHistory(list)
  })
  const speakerList = computed(() => {
    const list = toValue(listId)
    return list ? getSpeakerList(list) : undefined
  })
  const userQueue = computed(() => speakerList.value?.queue ?? [])
  const speakerQueue = computed(() => {
    const list = toValue(listId)
    if (!list) throw new Error('No listID, cant get speaker queue')
    return userQueue.value
      .map((user) => userToSpeaker(list, user))
      .filter(isQueuedSpeaker)
  })
  const speakerSystem = computed(
    () => speakerList.value && getRoomSpeakerSystem(speakerList.value.room)
  )

  /**
   * Not exported
   */
  const currentSpeaker = computed(() => {
    const list = toValue(listId)
    if (!list) return
    return getCurrent(list)
  })

  function enterList() {
    const list = toValue(listId)
    if (!list) throw new Error('Enter list requires list id')
    return speakerListType.api.action('enter', list)
  }
  function leaveList() {
    const list = toValue(listId)
    if (!list) throw new Error('Leave list requires list id')
    return speakerListType.api.action('leave', list)
  }

  // Start by user pk, or first in queue
  function startSpeaker(speaker?: number) {
    speaker = speaker || speakerQueue.value.at(0)?.pk
    if (!speaker) throw new Error('No speaker to start')
    return speakerApi.start(speaker)
  }

  async function stopSpeaker() {
    if (!currentSpeaker.value)
      throw new Error('No current speaker found on this list')
    await speakerApi.stop(currentSpeaker.value.pk)
  }

  function undoSpeaker() {
    if (!currentSpeaker.value)
      throw new Error('No current speaker found on this list')
    return speakerApi.undo(currentSpeaker.value.pk)
  }

  const userIsCurrentSpeaker = computed(
    () => speakerList.value?.current === authStore.user?.pk
  )

  const userInQueue = computed(
    () =>
      !userIsCurrentSpeaker.value &&
      !!authStore.user &&
      userQueue.value.includes(authStore.user.pk)
  )

  return {
    canEnterList: computed(
      () =>
        !userInQueue.value &&
        !userIsCurrentSpeaker.value &&
        speakerList.value &&
        canEnterList(speakerList.value)
    ),
    canLeaveList: computed(
      () =>
        userInQueue.value &&
        speakerList.value &&
        canLeaveList(speakerList.value)
    ),
    canStartSpeaker: computed(
      () => speakerList.value && canStartSpeaker(speakerList.value)
    ),
    speakerHistory,
    speakerList,
    speakerSystem,
    speakerQueue,
    userQueue,
    enterList,
    leaveList,
    startSpeaker,
    stopSpeaker,
    undoSpeaker
  }
}
