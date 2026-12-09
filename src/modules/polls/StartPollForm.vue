<script setup lang="ts" generic="Settings">
import { shallowReactive, shallowRef } from 'vue'

import { Poll } from './types'
import { PollPlugin } from './registry'
import PollFormFields from './PollFormFields.vue'

const props = defineProps<{
  allowStart: boolean
  createHandler(data: typeof poll, start: boolean): Promise<void>
  pollMethod: Omit<PollPlugin, 'criterion'>
  proposals: number
  /** Only offer "Create and start", e.g. in the plenary view */
  startOnly?: boolean
  title: string
}>()

const poll = shallowReactive({
  p_ord: 'c' as Poll['p_ord'],
  title: props.title,
  settings: props.pollMethod.getDefaultSettings?.(props.proposals) ?? null,
  withheld_result: false
})

const working = shallowRef(false)

async function createPoll(start = false) {
  working.value = true
  try {
    await props.createHandler(poll, start)
  } finally {
    // Errors are reported by the create handler
    working.value = false
  }
}
</script>

<template>
  <v-form @submit.prevent v-slot="{ isValid }" validate-on="input eager">
    <PollFormFields
      :poll-method="pollMethod"
      :proposals="proposals"
      v-model:p-ord="poll.p_ord"
      v-model:settings="poll.settings"
      v-model:title="poll.title"
      v-model:withheld-result="poll.withheld_result"
    />
    <div class="d-flex justify-end ga-1">
      <v-btn
        v-if="!startOnly"
        color="primary"
        :disabled="!isValid.value"
        :loading="working"
        prepend-icon="mdi-check"
        :text="$t('create')"
        variant="flat"
        @click="createPoll()"
      />
      <v-btn
        v-if="allowStart"
        color="accent"
        :disabled="!isValid.value"
        :loading="working"
        prepend-icon="mdi-play"
        :text="$t('poll.createAndStart')"
        variant="flat"
        @click="createPoll(true)"
      />
    </div>
  </v-form>
</template>
