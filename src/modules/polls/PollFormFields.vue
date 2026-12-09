<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import useRules from '@/composables/useRules'
import useProposalOrdering from '../proposals/useProposalOrdering'

import type { Poll } from './types'
import type { PollPlugin } from './registry'

defineProps<{
  /** Server errors, by field */
  errors?: { [field: string]: string[] | undefined }
  pollMethod: Pick<PollPlugin, 'settingsComponent'>
  proposals: number
}>()

const title = defineModel<string>('title', { required: true })
const pOrd = defineModel<Poll['p_ord']>('pOrd', { required: true })
const settings = defineModel<unknown>('settings', { required: true })
const withheldResult = defineModel<boolean>('withheldResult', {
  required: true
})

const { t } = useI18n()
const { maxLength, required } = useRules(t)
const { proposalOrderingOptions } = useProposalOrdering(t)
</script>

<template>
  <v-text-field
    :error-messages="errors?.title"
    :label="$t('title')"
    :rules="[maxLength(70), required]"
    v-model="title"
  />
  <v-select
    :error-messages="errors?.p_ord"
    item-props
    :items="proposalOrderingOptions"
    :label="$t('proposal.ordering')"
    :rules="[required]"
    v-model="pOrd"
  />
  <component
    v-if="pollMethod.settingsComponent"
    :is="pollMethod.settingsComponent"
    :proposals="proposals"
    v-model="settings"
  />
  <v-checkbox
    :error-messages="errors?.withheld_result"
    :label="$t('poll.result.withhold')"
    v-model="withheldResult"
  />
</template>
