<script setup lang="ts">
import { computed, ref, toRef, onBeforeUnmount, provide } from 'vue'
import { useI18n } from 'vue-i18n'

import ProgressBar from '@/components/ProgressBar.vue'
import WorkflowState from '@/components/WorkflowState.vue'
import DefaultDialog from '@/components/DefaultDialog.vue'
import QueryDialog from '@/components/QueryDialog.vue'
import useErrorHandler from '@/composables/useErrorHandler'

import usePoll from '../polls/usePoll'
import { Poll } from '../polls/types'
import { pollType } from '../polls/contentTypes'
import useRoom from '../rooms/useRoom'
import useRoomId from '../rooms/useRoomId'

provide('buttonMode', 'presentation')

const props = defineProps<{
  data: Poll
}>()

const { t } = useI18n()
const { handled } = useErrorHandler({ target: 'dialog' })
const pollId = toRef(props.data, 'pk')
const {
  canChange,
  isOngoing,
  isFinished,
  isWithheld,
  poll,
  pollMethodName,
  pollStatus,
  proposals,
  resultComponent,
  voteComponent
} = usePoll(pollId)
const roomId = useRoomId()
const { isBroadcasting, handleBroadcast } = useRoom(roomId)

const complete = computed(() => {
  if (!pollStatus.value) return false
  return pollStatus.value.voted === pollStatus.value.total
})
const progressText = computed(() => {
  if (!pollStatus.value) return ''
  return t(
    'poll.numVoted',
    pollStatus.value as Record<string, any>,
    pollStatus.value.voted
  )
})
const progressBar = computed(() => {
  if (!pollStatus.value) return
  return {
    value: pollStatus.value.voted,
    total: pollStatus.value.total,
    text: progressText.value,
    done: complete.value
  }
})

const working = ref(false)

async function cancel() {
  await transition('cancel')
}

async function close() {
  await transition('close')
}

async function transition(event: 'cancel' | 'close') {
  working.value = true
  await handled(
    () => pollType.sm.sendEvent(poll.value!, event, t),
    'transition'
  )
  working.value = false
}

/**
 * Unsets active poll in room, whether from created poll or broadcaster clicked to open an existing poll.
 */
onBeforeUnmount(() => {
  if (isBroadcasting.value) handleBroadcast({ poll: null })
})
</script>

<template>
  <main v-if="!poll" class="text-center">
    <v-progress-circular
      class="my-6"
      color="secondary"
      indeterminate
      size="large"
    />
  </main>
  <template v-else-if="isOngoing">
    <main class="mb-8">
      <p>
        {{
          $t('poll.pollDescription', {
            method: pollMethodName,
            count: poll.proposals.length
          })
        }}
      </p>
      <ProgressBar
        v-if="progressBar"
        v-bind="progressBar"
        absolute
        class="mt-8"
      />
      <v-alert
        v-if="poll.withheld_result"
        :text="$t('poll.result.willBeWithheld')"
        type="info"
        class="my-6"
      />
    </main>
    <div class="actions text-right">
      <DefaultDialog
        :title="$t('poll.ballot')"
        @update:model-value="
          isBroadcasting && handleBroadcast({ show_ballot: $event })
        "
        width="600px"
      >
        <template #activator="{ props }">
          <v-btn
            prepend-icon="mdi-vote"
            :text="$t('poll.showBallot')"
            variant="text"
            v-bind="props"
          />
        </template>
        <component
          :is="voteComponent"
          disabled
          :poll="poll"
          :proposals="proposals"
        />
      </DefaultDialog>
      <QueryDialog
        :confirm="cancel"
        :text="$t('poll.confirmCancel')"
        color="warning"
      >
        <template #activator="{ props }">
          <v-btn
            color="warning"
            :loading="working"
            prepend-icon="mdi-cancel"
            :text="$t('poll.cancel')"
            variant="text"
            v-bind="props"
          />
        </template>
      </QueryDialog>
      <v-btn
        color="primary"
        :loading="working"
        prepend-icon="mdi-gavel"
        :text="$t('poll.close')"
        variant="elevated"
        @click="close"
      />
    </div>
  </template>
  <main v-else>
    <p class="mb-4">
      {{ $t('poll.result.method', { method: pollMethodName }) }}
    </p>
    <div v-if="isFinished">
      <component
        :is="resultComponent"
        :result="poll.result"
        :abstain-count="poll.abstain_count"
        :proposals="poll.proposals"
      />
    </div>
    <v-alert
      v-else-if="isWithheld"
      class="mt-6"
      :text="$t('poll.result.withheldExplanation')"
      type="info"
    />
    <WorkflowState
      v-else
      :admin="canChange"
      :content-type="pollType"
      :object="poll"
    />
  </main>
</template>
