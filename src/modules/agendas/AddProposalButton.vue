<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import AddProposalModal from '../proposals/AddProposalModal.vue'

import useAgendaItem from './useAgendaItem'

const props = defineProps<{
  agendaId: number
  iconOnly?: boolean
  /** For narrow places, where it's clear from the context what is added */
  short?: boolean
}>()

const { t } = useI18n()
const { agendaItem, canAddProposal, proposalBlockReason } = useAgendaItem(
  () => props.agendaId
)

const tBlockReason = computed(() => {
  switch (proposalBlockReason.value) {
    case 'blocked':
      return t('agenda.proposalBlocked.blocked')
    case 'closed':
      return t('agenda.proposalBlocked.closed')
    case 'nonProposer':
      return t('agenda.proposalBlocked.nonProposer')
  }
})

const buttonProps = computed(() => {
  const text = t('proposal.add')
  // Moderators can add proposals when others can't
  const icon =
    canAddProposal.value && agendaItem.value?.block_proposals
      ? 'mdi-lock-outline'
      : 'mdi-text-box-plus-outline'
  if (props.iconOnly)
    return { 'aria-label': text, icon, size: 'small', title: text }
  if (props.short)
    return {
      'aria-label': text,
      size: 'small',
      text: t('add'),
      title: text
    }
  return { prependIcon: icon, text }
})
</script>

<template>
  <!-- The dialog opens from here, but shouldn't look like its surroundings -->
  <v-defaults-provider v-if="canAddProposal" root>
    <AddProposalModal>
      <template #activator="{ props: activatorProps }">
        <v-btn
          color="primary"
          variant="flat"
          v-bind="{ ...buttonProps, ...activatorProps }"
        />
      </template>
    </AddProposalModal>
  </v-defaults-provider>
  <v-btn
    v-else
    v-tooltip="tBlockReason"
    color="primary"
    variant="tonal"
    v-bind="buttonProps"
  />
</template>
