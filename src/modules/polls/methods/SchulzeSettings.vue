<script setup lang="ts">
import { shallowReactive, shallowRef, watch, watchEffect } from 'vue'

interface Settings {
  deny_proposal: boolean
  stars: number
}

const props = defineProps<{
  modelValue: Settings
  proposals: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: Settings): void
}>()

const settings = shallowReactive(props.modelValue)

watch(settings, (value) => emit('update:modelValue', value))

// Two proposals require the deny proposal. The moderator's own choice is kept,
// so it's back if more proposals are selected.
const denyProposal = shallowRef(settings.deny_proposal)
watchEffect(() => {
  settings.deny_proposal = props.proposals === 2 || denyProposal.value
})
</script>

<template>
  <v-slider
    :label="$t('poll.schulze.numberOfStars')"
    hide-details
    min="3"
    max="20"
    step="1"
    v-model="settings.stars"
  >
    <template #append>
      <v-avatar color="secondary" :text="settings.stars.toString()" />
    </template>
  </v-slider>
  <v-checkbox
    :disabled="proposals === 2"
    hide-details
    :label="$t('poll.schulze.addDenyProposal')"
    :model-value="settings.deny_proposal"
    @update:model-value="denyProposal = !!$event"
  />
</template>
