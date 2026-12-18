<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { orderBy } from '@/utils'

import useMeeting from '../meetings/useMeeting'
import PollCard from '../polls/Poll.vue'
import { PollState } from '../polls/types'
import usePollStore from '../polls/usePollStore'
import { proposalType } from '../proposals/contentTypes'
import { isVisibleParagraphProposal, ProposalState } from '../proposals/types'
import useProposalStore from '../proposals/useProposalStore'

import AgendaItemDescription from './AgendaItemDescription.vue'
import AISpeakerLists from './AISpeakerLists.vue'
import { AgendaItem } from './types'
import useAgendaItem from './useAgendaItem'
import useAgendaUnread from './useAgendaUnread'
import { getAgendaItemRoute } from './utils'

// Decided ones first. Retracted proposals aren't counted, here or in the total.
const PROPOSAL_STATE_ORDER = [
  ProposalState.Approved,
  ProposalState.Voting,
  ProposalState.Published,
  ProposalState.Denied,
  ProposalState.Unhandled
] as const

const props = defineProps<{
  agendaItem: AgendaItem
  loading?: boolean
}>()

const editing = defineModel<boolean>('editing')

const { t } = useI18n()
const { meeting } = useMeeting(() => props.agendaItem.meeting)
const { getAiPolls } = usePollStore()
const { agendaBody, canAddProposal } = useAgendaItem(() => props.agendaItem.pk)
const { posts, proposals } = useAgendaUnread(() => props.agendaItem.pk)

const ongoingPolls = computed(() =>
  orderBy(getAiPolls(props.agendaItem.pk, PollState.Ongoing), 'started')
)

const { countAiProposals, getAiDocuments } = useProposalStore()

const documents = computed(() =>
  getAiDocuments(props.agendaItem.pk).map(({ paragraphs, pk, title }) => ({
    pk,
    proposalCount: countAiProposals(props.agendaItem.pk, (p) =>
      paragraphs.some(({ tag }) => isVisibleParagraphProposal(p, tag))
    ),
    title
  }))
)
const toDocuments = computed(() =>
  getAgendaItemRoute(props.agendaItem, meeting.value, 'documents')
)

const proposalStates = computed(() =>
  PROPOSAL_STATE_ORDER.map((state) => {
    const count = countAiProposals(
      props.agendaItem.pk,
      (p) => p.state === state
    )
    const { color, icon, translate } = proposalType.sm.getState(state)!
    return {
      color,
      count,
      icon,
      state,
      text: `${count} ${translate(t, count)}`
    }
  }).filter(({ count }) => count)
)

const contentCards = computed(() => [
  {
    icon: 'mdi-text-box-outline',
    id: 'proposals',
    title: t('proposal.proposalCount', proposals.value.total),
    unread: proposals.value.unread
  },
  {
    icon: 'mdi-comment-text-outline',
    id: 'posts',
    title: t('discussion.postCount', posts.value.total),
    unread: posts.value.unread
  }
])
const toContent = computed(() =>
  getAgendaItemRoute(props.agendaItem, meeting.value, 'proposals')
)
</script>

<template>
  <v-row>
    <v-col cols="12" lg="8">
      <v-card
        v-for="{ pk, proposalCount, title } in documents"
        :key="pk"
        append-icon="mdi-chevron-right"
        class="agenda-document mb-4"
        color="primary"
        prepend-icon="mdi-text-box-search-outline"
        :subtitle="
          canAddProposal
            ? $t('agenda.documentPropose')
            : $t('agenda.documentRead')
        "
        :title="title"
        :to="toDocuments"
        variant="tonal"
      >
        <v-card-text v-if="proposalCount">
          {{ $t('agenda.documentProposals', proposalCount) }}
        </v-card-text>
      </v-card>
      <AgendaItemDescription
        v-model:editing="editing"
        :agenda-item="agendaItem"
        :body="agendaBody"
      />
      <v-row>
        <v-col
          v-for="{ icon, id, title, unread } in contentCards"
          :key="id"
          cols="12"
          sm="6"
        >
          <v-card
            append-icon="mdi-chevron-right"
            :loading="loading"
            :prepend-icon="icon"
            :subtitle="unread ? $t('agenda.newCount', unread) : undefined"
            :title="title"
            :to="toContent"
          >
            <v-card-text
              v-if="id === 'proposals' && proposalStates.length"
              class="d-flex flex-wrap ga-1"
            >
              <v-chip
                v-for="{ color, icon, state, text } in proposalStates"
                :key="state"
                :color="color"
                :prepend-icon="icon"
                size="small"
                :text="text"
              />
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
    </v-col>
    <v-col cols="12" lg="4">
      <section v-if="ongoingPolls.length" class="mb-4">
        <h2 class="mb-2">{{ $t('plenary.ongoingPolls') }}</h2>
        <div class="d-flex flex-column ga-2">
          <PollCard v-for="poll in ongoingPolls" :key="poll.pk" :poll="poll" />
        </div>
      </section>
      <AISpeakerLists :agendaId="agendaItem.pk" />
    </v-col>
  </v-row>
</template>
