<script setup lang="ts">
import { computed, shallowReactive, shallowRef, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

interface Settings {
  deny_proposal: boolean
  stars: number
  winners: number | null
}

const props = defineProps<{
  modelValue: Settings
  proposals: number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: Settings): void
}>()

const { t } = useI18n()

const settings = shallowReactive(props.modelValue)

watch(settings, (value) => emit('update:modelValue', value))

// Two proposals require the deny proposal. The moderator's own choice is kept,
// so it's back if more proposals are selected.
const denyProposal = shallowRef(settings.deny_proposal)
const winners = shallowRef(settings.winners)
watchEffect(() => {
  const deny = props.proposals === 2 || denyProposal.value
  settings.deny_proposal = deny
  // More winners than the poll method accepts means ranking all
  const maxWinners = deny ? props.proposals : props.proposals - 1
  settings.winners =
    winners.value && winners.value <= maxWinners ? winners.value : null
})

function setWinners(value: number) {
  winners.value = value === props.proposals ? null : value
}

const winnersHint = computed(() => {
  return settings.winners
    ? t('poll.schulze.winnerCount', settings.winners)
    : t('poll.schulze.rankAll')
})
</script>

<template>
  <v-slider
    :label="$t('winners')"
    :hint="winnersHint"
    persistent-hint
    :max="proposals"
    min="2"
    :model-value="settings.winners ?? proposals"
    step="1"
    @update:model-value="setWinners"
  >
    <template #append>
      <v-avatar
        color="secondary"
        :icon="settings.winners ? undefined : 'mdi-asterisk'"
        :text="settings.winners?.toString()"
      />
    </template>
  </v-slider>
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
