<script setup lang="ts">
import { computed } from 'vue'

import useAgendaId from '../agendas/useAgendaId'

import TextDocument from './TextDocument.vue'
import useProposalStore from './useProposalStore'

const agendaId = useAgendaId()
const { getAiDocuments } = useProposalStore()
const documents = computed(() => getAiDocuments(agendaId.value))
</script>

<template>
  <div class="d-flex flex-column ga-8">
    <TextDocument v-for="doc in documents" :key="doc.pk" :document="doc" />
  </div>
</template>
