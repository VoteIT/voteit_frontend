import { computed, MaybeRefOrGetter, toValue } from 'vue'
import { RouteLocationNamedRaw } from 'vue-router'
import { useStorage } from '@vueuse/core'

import useAuthStore from '../auth/useAuthStore'
import usePoll from '../polls/usePoll'
import useProposalStore from '../proposals/useProposalStore'
import { SpeakerSystemState } from '../speakerLists/types'
import useSpeakerStore from '../speakerLists/useSpeakerStore'

import useRoomStore from './useRoomStore'
import { roomType } from './contentTypes'
import { RoomRouteParams } from './utils'

/**
 * Set client to passive mode to disable interaction in real-time view (no speaker registration or voting)
 * Used when connecting computer to projector.
 */
const passiveMode = useStorage('room:passiveMode', false)

const textSize = useStorage<'normal' | 'large' | 'x-large'>(
  'room.textSize',
  'normal'
)

export default function useRoom(roomId: MaybeRefOrGetter<number>) {
  const authStore = useAuthStore()
  const store = useRoomStore()
  const { findSpeakerSystem } = useSpeakerStore()
  const proposalStore = useProposalStore()
  const _roomId = computed(() => toValue(roomId))

  const meetingRoom = computed(() => store.getRoom(_roomId.value))
  const highlighted = computed(() => store.getHighlighted(_roomId.value))
  const highlightedProposals = computed(() =>
    highlighted.value ? proposalStore.getProposals(highlighted.value) : []
  )

  /**
   * Is anyone broadcasting?
   */
  const hasBroadcast = computed(() => {
    if (!meetingRoom.value) return false
    return meetingRoom.value.open && meetingRoom.value.send_proposals
  })

  /**
   * Is current user broadcasting?
   */
  const isBroadcaster = computed(() => {
    if (!meetingRoom.value) return false
    return (
      hasBroadcast.value && meetingRoom.value.handler === authStore.user?.pk
    )
  })

  /**
   * Is current broadcasting session.
   */
  const isBroadcasting = computed(
    () => store.hasRoomToken(_roomId.value) && isBroadcaster.value
  )

  /**
   * Use this to react and open selected poll in real-time view.
   */
  const { poll: roomOpenPoll } = usePoll(
    computed(() => meetingRoom.value?.poll ?? 0)
  )

  async function setOpen(open: boolean) {
    await roomType.api.patch(_roomId.value, { open })
  }

  /**
   * Wrapper to handle room broadcast (proposal tab)
   */
  function handleBroadcast(
    values: Parameters<(typeof store)['handleRoom']>[1]
  ) {
    return store.handleRoom(_roomId.value, values)
  }

  /**
   * Wrapper to handle room speaker lists (speaker tab)
   */
  function handleSpeaker(
    values: Parameters<(typeof store)['handleSpeaker']>[1]
  ) {
    return store.handleSpeaker(_roomId.value, values)
  }

  const speakerSystem = computed(() =>
    findSpeakerSystem((s) => s.room === _roomId.value)
  )
  const hasSpeakerLists = computed(
    () => speakerSystem.value?.state === SpeakerSystemState.Active
  )

  function getRoomRoute(
    name: 'room:broadcast' | 'room:main',
    params?: Partial<RoomRouteParams>
  ): RouteLocationNamedRaw {
    return {
      name,
      params: {
        roomId: _roomId.value,
        id: meetingRoom.value?.meeting,
        ...params
      }
    }
  }

  const realTimeRoute = computed(() => getRoomRoute('room:main'))

  return {
    hasBroadcast,
    hasSpeakerLists,
    highlighted,
    highlightedProposals,
    isBroadcaster,
    isBroadcasting,
    meetingRoom,
    passiveMode,
    realTimeRoute,
    roomOpenPoll,
    speakerSystem,
    textSize,
    getRoomRoute,
    handleBroadcast,
    handleSpeaker,
    setOpen
  }
}
