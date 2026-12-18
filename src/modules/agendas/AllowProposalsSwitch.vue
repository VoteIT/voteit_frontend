<script setup lang="ts">
import useAgendaId from './useAgendaId'
import useAllowProposals from './useAllowProposals'

const { allowProposals, canChangeAgendaItem, saving, setAllowProposals } =
  useAllowProposals(useAgendaId())
</script>

<template>
  <v-switch
    v-if="canChangeAgendaItem"
    :disabled="saving"
    :label="$t('agenda.allowProposals')"
    :model-value="allowProposals"
    hide-details
    @update:model-value="setAllowProposals(!!$event)"
  />
</template>
