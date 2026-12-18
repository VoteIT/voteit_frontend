<script setup lang="ts">
import { computed } from 'vue'

import WorkflowState from '@/components/WorkflowState.vue'

import { proposalType } from '../proposals/contentTypes'
import ProposalSheet from '../proposals/ProposalSheet.vue'
import TextDocuments from '../proposals/TextDocuments.vue'
import {
  isDiffProposal,
  paragraphProposalStates,
  ProposalState
} from '../proposals/types'
import useProposalStore from '../proposals/useProposalStore'

import AddProposalButton from './AddProposalButton.vue'
import useAgendaItem from './useAgendaItem'

const props = defineProps<{
  agendaId: number
  loading?: boolean
}>()

const { canAddProposal } = useAgendaItem(() => props.agendaId)
const { getAiProposals } = useProposalStore()

/** Those that aren't a new wording of a paragraph, in the states shown there */
const otherProposals = computed(() =>
  getAiProposals(
    props.agendaId,
    (p) => !isDiffProposal(p) && paragraphProposalStates.has(p.state),
    (p) => p.created
  )
)
</script>

<template>
  <v-row>
    <v-col cols="12" lg="8">
      <v-progress-circular v-if="loading" indeterminate class="my-2" />
      <TextDocuments />
    </v-col>
    <v-col cols="12" lg="4">
      <v-alert
        icon="mdi-information-outline"
        :title="$t('agenda.documentHelp.title')"
      >
        <p>{{ $t('agenda.documentHelp.intro') }}</p>
        <template v-if="canAddProposal">
          <p class="mt-2">
            {{
              $t('agenda.documentHelp.propose', {
                button: $t('proposal.change')
              })
            }}
          </p>
          <p class="mt-2">
            <strong>{{ $t('agenda.documentHelp.oneChange') }}</strong>
            {{ $t('agenda.documentHelp.oneChangeReason') }}
          </p>
          <p class="mt-2">
            {{ $t('agenda.documentHelp.ordinary', { button: $t('add') }) }}
          </p>
        </template>
        <p class="mt-2">{{ $t('agenda.documentHelp.proposals') }}</p>
        <p class="mt-2">{{ $t('agenda.documentHelp.tags') }}</p>
      </v-alert>
      <section class="other-proposals mt-6">
        <div class="d-flex flex-wrap align-center ga-2 mb-3">
          <h2 class="flex-grow-1">{{ $t('proposal.otherProposals') }}</h2>
          <AddProposalButton :agenda-id="agendaId" short />
        </div>
        <div class="d-flex flex-column ga-3">
          <ProposalSheet
            v-for="proposal in otherProposals"
            :key="proposal.pk"
            border
            :proposal="proposal"
          >
            <template
              v-if="proposal.state !== ProposalState.Published"
              #actions
            >
              <WorkflowState :content-type="proposalType" :object="proposal" />
            </template>
          </ProposalSheet>
        </div>
      </section>
    </v-col>
  </v-row>
</template>
