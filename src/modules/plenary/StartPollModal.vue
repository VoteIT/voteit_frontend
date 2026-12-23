<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'

import useErrorHandler from '@/composables/useErrorHandler'

import useAgendaId from '../agendas/useAgendaId'
import useAgendaItem from '../agendas/useAgendaItem'
import useRoom from '../rooms/useRoom'
import useRoomId from '../rooms/useRoomId'
import useMeetingId from '../meetings/useMeetingId'
import { Poll } from '../polls/types'
import { PollStartData } from '../polls/methods/types'
import useMeetingPolls from '../polls/useMeetingPolls'
import usePollStore from '../polls/usePollStore'
import { Proposal } from '../proposals/types'

import PollModal from './PollModal.vue'

const props = defineProps<{
  methodName: Poll['method_name']
  proposals: Proposal[]
  settings: object | null
  // Optional form values - quick start uses defaults
  title?: string
  p_ord?: Poll['p_ord']
  withheld_result?: boolean
}>()

defineEmits<{
  (e: 'cancel'): void
}>()

const meetingId = useMeetingId()
const agendaId = useAgendaId()
const { nextPollTitle } = useAgendaItem(agendaId)
const roomId = useRoomId()
const { isBroadcasting, handleBroadcast } = useRoom(roomId)
const { meetingOngoingPolls } = useMeetingPolls(meetingId)
const { createPoll: create, getPoll } = usePollStore()
const { fieldErrors, clearErrors, handleRestError } = useErrorHandler()

/**
 * The server's own messages, without field names. A failed start is rarely
 * about anything picked here - usually the meeting or agenda item state.
 */
const errorText = computed(
  () => Object.values(fieldErrors.value).flat().join(' ') || undefined
)

/**
 * Ongoing polls with any on the selected proposals.
 * If user tries to start a poll with any of these, have them confirm that it's ok
 */
const blockingPolls = computed(() =>
  meetingOngoingPolls.value.filter((poll) =>
    poll.proposals.some((pid) =>
      props.proposals.some((prop) => prop.pk === pid)
    )
  )
)

/**
 * Blocking poll names for template
 */
const blockingPollNames = computed(() =>
  blockingPolls.value.map((p) => p.title).join(', ')
)

const createdId = shallowRef<number>()
const createdPoll = computed(() =>
  typeof createdId.value === 'number' ? getPoll(createdId.value) : undefined
)

const broadcasting = shallowRef(false)
const broadcastFailed = shallowRef(false)
async function broadcastPoll(poll: number) {
  broadcasting.value = true
  clearErrors()
  try {
    await handleBroadcast({ poll })
    broadcastFailed.value = false
  } catch (e) {
    handleRestError(e)
    broadcastFailed.value = true
  }
  broadcasting.value = false
}

const createState = shallowRef<'creating' | 'done' | 'failed'>()
async function createPoll() {
  createState.value = 'creating'
  clearErrors()
  const pollData: PollStartData = {
    agenda_item: agendaId.value,
    meeting: meetingId.value,
    proposals: props.proposals.map((p) => p.pk),
    method_name: props.methodName,
    start: true,
    settings: props.settings,
    title: props.title ?? nextPollTitle.value,
    withheld_result: props.withheld_result // Boolean props default to false
  }
  if (props.p_ord) pollData.p_ord = props.p_ord
  try {
    const { pk } = await create(pollData)
    createdId.value = pk
    createState.value = 'done'
    broadcastPoll(pk)
  } catch (e) {
    handleRestError(e)
    createState.value = 'failed'
  }
}

const takingOver = shallowRef(false)
const takeOverFailed = shallowRef(false)
/**
 * Also starts the poll, unless that needs to be confirmed. If broadcasting was
 * lost after the poll was started, it's broadcasted again instead.
 */
async function takeOverAndStart() {
  takingOver.value = true
  takeOverFailed.value = false
  clearErrors()
  try {
    await handleBroadcast({
      agenda_item: agendaId.value,
      highlighted: props.proposals.map((p) => p.pk),
      send_proposals: true
    })
  } catch (e) {
    // Don't start the poll - it would run unseen behind this prompt
    handleRestError(e)
    takeOverFailed.value = true
    return
  } finally {
    takingOver.value = false
  }
  if (typeof createdId.value === 'number') broadcastPoll(createdId.value)
  else if (!blockingPolls.value.length) createPoll()
}

onMounted(() => {
  if (!isBroadcasting.value || blockingPolls.value.length) return
  createPoll()
})
</script>

<template>
  <div v-if="!isBroadcasting">
    <v-alert
      class="mb-4"
      icon="mdi-broadcast-off"
      :text="$t('plenary.requiresBroadcastingDescription')"
      :title="$t('plenary.requiresBroadcasting')"
      type="warning"
    />
    <v-alert
      v-if="takeOverFailed"
      class="mb-4"
      :text="errorText"
      :title="$t('plenary.takeOverBroadcastFailed')"
      type="error"
    />
    <div class="text-right">
      <v-btn :text="$t('cancel')" variant="text" @click="$emit('cancel')" />
      <v-btn
        color="warning"
        :loading="takingOver"
        prepend-icon="mdi-broadcast"
        :text="$t('plenary.takeOverBroadcast')"
        @click="takeOverAndStart"
      />
    </div>
  </div>
  <template v-else-if="createdPoll">
    <v-alert
      v-if="broadcastFailed"
      class="mb-4"
      :text="errorText"
      :title="$t('plenary.broadcastPollFailed')"
      type="error"
    >
      <template #append>
        <v-btn
          :loading="broadcasting"
          :text="$t('tryAgain')"
          variant="outlined"
          @click="broadcastPoll(createdPoll.pk)"
        />
      </template>
    </v-alert>
    <PollModal :data="createdPoll" />
  </template>
  <div v-else-if="createState === 'failed'">
    <v-alert
      class="mb-4"
      :text="errorText"
      :title="$t('plenary.createPollFailed')"
      type="error"
    />
    <div class="text-right">
      <v-btn :text="$t('close')" variant="text" @click="$emit('cancel')" />
    </div>
  </div>
  <div v-else-if="!createState && blockingPolls.length">
    <p class="mb-6">
      <i18n-t
        keypath="plenary.confirmStartBlockingPolls"
        :plural="blockingPolls.length"
      >
        <template #polls>
          <em>
            {{ blockingPollNames }}
          </em>
        </template>
      </i18n-t>
    </p>
    <div class="text-right">
      <v-btn :text="$t('cancel')" variant="text" @click="$emit('cancel')" />
      <v-btn
        color="warning"
        :loading="!!createState"
        :text="$t('plenary.startPoll')"
        @click="createPoll"
      />
    </div>
  </div>
  <v-progress-circular indeterminate v-else class="mb-4" />
</template>
