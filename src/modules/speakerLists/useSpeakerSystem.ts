import { computed, MaybeRefOrGetter, toValue } from 'vue'

import useSpeakerStore from './useSpeakerStore'
import { canChangeSpeakerLists, canManageSystem } from './rules'
import useSpeakerList from './useSpeakerList'
import { speakerSystemType } from './contentTypes'

export default function useSpeakerSystem(
  room: MaybeRefOrGetter<number>,
  agendaItem?: MaybeRefOrGetter<number>
) {
  const {
    getCurrent,
    getSpeakerList,
    getRoomSpeakerLists,
    getRoomSpeakerSystem
  } = useSpeakerStore()
  const speakerSystem = computed(() => getRoomSpeakerSystem(toValue(room)))
  /**
   * The ID of currently active speaker list on this system
   */
  const systemActiveListId = computed(
    () => speakerSystem.value?.active_list ?? null
  )
  const systemActiveList = computed(() =>
    speakerSystem.value?.active_list
      ? getSpeakerList(speakerSystem.value.active_list)
      : undefined
  )
  const currentlySpeaking = computed(
    () => systemActiveList.value && getCurrent(systemActiveList.value.pk)
  )
  const currentSpeakerQueue = computed(() => systemActiveList.value?.queue)

  const { stopSpeaker } = useSpeakerList(systemActiveListId)
  async function setActiveList(
    system: number,
    active_list: number | null,
    stopActiveSpeaker = false
  ) {
    if (stopActiveSpeaker && systemActiveListId.value) await stopSpeaker()
    await speakerSystemType.api.patch(system, { active_list })
  }

  return {
    canChangeSpeakerLists: computed(() =>
      canChangeSpeakerLists(speakerSystem.value)
    ),
    /**
     * Undefined without a system, which usePermission doesn't take as denied
     */
    canManageSystem: computed(
      () => speakerSystem.value && canManageSystem(speakerSystem.value)
    ),
    currentSpeakerQueue,
    currentlySpeaking,
    speakerSystem,
    speakerLists: computed(() =>
      getRoomSpeakerLists(toValue(room), toValue(agendaItem))
    ),
    systemActiveList,
    systemActiveListId,
    setActiveList
  }
}
