<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { orderBy } from '@/utils'

import useMeeting from '../meetings/useMeeting'
import PollCard from '../polls/Poll.vue'
import { PollState } from '../polls/types'
import usePollStore from '../polls/usePollStore'

import AgendaItemDescription from './AgendaItemDescription.vue'
import AISpeakerLists from './AISpeakerLists.vue'
import { AgendaItem } from './types'
import useAgendaItem from './useAgendaItem'
import useAgendaUnread from './useAgendaUnread'
import { getAgendaItemRoute } from './utils'

const props = defineProps<{
  agendaItem: AgendaItem
  loading?: boolean
}>()

const editing = defineModel<boolean>('editing')

const { t } = useI18n()
const { meeting } = useMeeting(() => props.agendaItem.meeting)
const { getAiPolls } = usePollStore()
const { agendaBody } = useAgendaItem(() => props.agendaItem.pk)
const { posts, proposals } = useAgendaUnread(() => props.agendaItem.pk)

const ongoingPolls = computed(() =>
  orderBy(getAiPolls(props.agendaItem.pk, PollState.Ongoing), 'started')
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
          />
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
