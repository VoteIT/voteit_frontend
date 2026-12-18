<script setup lang="ts">
import { computed } from 'vue'

import Dropdown from '@/components/Dropdown.vue'
import Tag from '@/components/Tag.vue'

import Comments from '../discussions/Comments.vue'
import useDiscussionStore from '../discussions/useDiscussionStore'
import AgendaProposals from '../proposals/AgendaProposals.vue'
import { Proposal } from '../proposals/types'
import useProposalStore from '../proposals/useProposalStore'

import { AgendaItem } from './types'
import useAgendaFilter from './useAgendaFilter'

const props = defineProps<{
  agendaItem: AgendaItem
  loading?: boolean
}>()

const { getAiDiscussions } = useDiscussionStore()
const { anyAiProposal, getAiProposals } = useProposalStore()
const {
  agendaFilter,
  isModified,
  clearFilter,
  stateIncluded,
  tagIncluded,
  orderContent
} = useAgendaFilter()

function proposalFilter(p: Proposal) {
  return tagIncluded(p.tags) && stateIncluded(p.state)
}
const sortedProposals = computed(() =>
  getAiProposals(
    props.agendaItem.pk,
    proposalFilter,
    (p) => p.created,
    agendaFilter.order === 'desc'
  )
)
const hiddenProposals = computed(() =>
  getAiProposals(
    props.agendaItem.pk,
    (p) => !proposalFilter(p),
    (p) => p.created,
    agendaFilter.order === 'desc'
  )
)
const hasProposals = computed(() => anyAiProposal(props.agendaItem.pk))

const sortedDiscussions = computed(() =>
  orderContent(
    getAiDiscussions(props.agendaItem.pk, (d) => tagIncluded(d.tags))
  )
)
</script>

<template>
  <v-row>
    <v-col cols="12" md="7" class="agenda-proposals">
      <h2 class="mb-2">
        {{ $t('proposal.proposals') }}
      </h2>
      <v-alert
        v-if="!hasProposals"
        class="mb-2"
        icon="mdi-filter-outline"
        :text="$t('agenda.helpNoProposals')"
        type="info"
      />
      <v-alert
        v-else-if="agendaFilter.tag"
        class="mb-2"
        icon="mdi-filter-outline"
        type="info"
      >
        {{ $t('agenda.filteringOnTag') }}
        <Tag :name="agendaFilter.tag" disabled class="ml-2" />
        <template #append>
          <v-btn
            prepend-icon="mdi-undo-variant"
            size="small"
            :text="$t('defaultFilters')"
            @click="clearFilter"
          />
        </template>
      </v-alert>
      <v-alert
        v-else-if="hasProposals && !sortedProposals.length"
        class="mb-2"
        icon="mdi-filter-outline"
        :text="$t('agenda.helpNoProposalsInFilter')"
        type="info"
      >
        <template #append>
          <v-btn
            v-if="isModified"
            prepend-icon="mdi-undo-variant"
            size="small"
            :text="$t('defaultFilters')"
            @click="clearFilter"
          />
        </template>
      </v-alert>
      <AgendaProposals :proposals="sortedProposals" />
      <Dropdown
        class="mt-8"
        v-if="hiddenProposals.length"
        :title="$t('agenda.hiddenProposals', hiddenProposals.length)"
      >
        <AgendaProposals :proposals="hiddenProposals" />
      </Dropdown>
    </v-col>
    <v-col cols="12" md="5" class="agenda-discussions">
      <h2 class="mb-2">
        {{ $t('discussion.discussions') }}
      </h2>
      <v-progress-circular v-if="loading" indeterminate class="my-2" />
      <v-alert
        v-if="agendaItem.block_discussion"
        class="mb-4"
        icon="mdi-comment-off"
        :text="$t('discussion.closed')"
      />
      <Comments :comments="sortedDiscussions" />
    </v-col>
  </v-row>
</template>
