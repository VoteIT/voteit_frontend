<script setup lang="ts">
import { computed, shallowReactive, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { TreeMenuLink } from '@/utils/types'
import CollapsibleMenu from '@/components/CollapsibleMenu.vue'
import { AgendaState } from '@/modules/agendas/types'
import { agendaItemType } from '@/modules/agendas/contentTypes'
import useAgendaTags from '@/modules/agendas/useAgendaTags'
import useAgenda from '@/modules/agendas/useAgenda'
import useAgendaStore from '@/modules/agendas/useAgendaStore'
import { getAgendaItemRoute } from '@/modules/agendas/utils'
import usePollStore from '@/modules/polls/usePollStore'
import { PollState } from '@/modules/polls/types'
import useProposalStore from '@/modules/proposals/useProposalStore'
import useMeeting from '../useMeeting'
import useMeetingId from '../useMeetingId'
import { Proposal, ProposalState } from '@/modules/proposals/types'

const { t } = useI18n()
const route = useRoute()
const meetingId = useMeetingId()
const { meeting, isModerator } = useMeeting(meetingId)
const { getAgendaItem, hasNewContent } = useAgendaStore()
const { agenda, filteredAgenda } = useAgenda(
  meetingId,
  computed(() => selectedAgendaTag.value) // Cirkular
)
const { agendaTags, selectedAgendaTag } = useAgendaTags(agenda)
const { getAiPolls } = usePollStore()
const { countAiProposals } = useProposalStore()

function getAiType(state: string) {
  return filteredAgenda.value.filter((ai) => ai.state === state)
}

const aiGroups = computed(() =>
  agendaItemType.sm.getPriorityStates(
    (s) => s.state !== AgendaState.Private || !!isModerator.value
  )
)

/**
 * Retracted proposals shouldn't be counted in agenda item menu
 */
function isCountedProposal({ state }: Proposal) {
  return state !== ProposalState.Retracted
}

/**
 * Get menu items for a given agenda state
 */
function getAIMenuItems(s: (typeof aiGroups)['value'][number]): TreeMenuLink[] {
  return getAiType(s.state).map((ai) => ({
    title: ai.title,
    to: getAgendaItemRoute(ai, meeting.value),
    icons: getAiPolls(ai.pk, PollState.Ongoing).length
      ? ['mdi-star-outline']
      : [],
    count: countAiProposals(ai.pk, isCountedProposal) || undefined,
    hasNewItems: hasNewContent(ai)
  }))
}

const agendaLinks = computed(() =>
  isModerator.value
    ? [
        {
          title: t('agenda.edit'),
          to: { name: 'agendaEdit' },
          icons: ['mdi-pencil']
        }
      ]
    : []
)

const MENU_STATES = [
  AgendaState.Closed,
  AgendaState.Ongoing,
  AgendaState.Private,
  AgendaState.Upcoming
] as const

/**
 * Open the current agenda item's state, or else the first non-empty one.
 * The agenda is already loaded here: meetingRequirement blocks until the
 * meeting channel is in. Later navigation is handled by auto-open.
 */
const initialState =
  (route.name === 'agendaItem'
    ? getAgendaItem(Number(route.params.aid))?.state
    : undefined) ?? aiGroups.value.find((s) => getAiType(s.state).length)?.state

const openMenus = shallowReactive(
  Object.fromEntries(MENU_STATES.map((s) => [s, s === initialState]))
)

const AgendaMenus = computed(() =>
  aiGroups.value.map((s) => {
    const items = getAIMenuItems(s)
    const count = selectedAgendaTag.value
      ? `${items.length}/${
          agenda.value.filter((ai) => ai.state === s.state).length
        }`
      : items.length
    return {
      count,
      items,
      state: s.state,
      title: s.translate(t, items.length)
    }
  })
)

const filterMenuOpen = shallowRef(false)
const isOpen = shallowRef(true)
</script>

<template>
  <li>
    <CollapsibleMenu
      auto-open
      icon="mdi-format-list-bulleted"
      :links="agendaLinks"
      :title="$t('agenda.agenda')"
      v-model="isOpen"
    >
      <template #prepend v-if="agendaTags.length">
        <div class="d-flex ml-8 mb-1 mr-2">
          <v-btn
            :append-icon="
              filterMenuOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'
            "
            class="flex-grow-1"
            size="small"
            :text="$t('filter')"
            variant="text"
            @click="filterMenuOpen = !filterMenuOpen"
          />
          <v-btn
            variant="text"
            size="small"
            :disabled="!selectedAgendaTag"
            @click="selectedAgendaTag = undefined"
          >
            <v-icon icon="mdi-undo" />
          </v-btn>
        </div>
        <v-expand-transition>
          <div v-show="filterMenuOpen">
            <v-chip-group
              column
              class="mt-n2 ml-8"
              v-model="selectedAgendaTag"
              :items="agendaTags"
            >
              <v-chip
                v-for="tag in agendaTags"
                :key="tag"
                size="small"
                :text="tag"
                :value="tag"
              />
            </v-chip-group>
          </div>
        </v-expand-transition>
      </template>
      <template #append>
        <CollapsibleMenu
          v-for="menu in AgendaMenus"
          auto-open
          :key="menu.state"
          :links="menu.items"
          :title="menu.title"
          v-model="openMenus[menu.state]"
          @activated="isOpen = true"
        >
          <template #appendTitle> ({{ menu.count }}) </template>
        </CollapsibleMenu>
      </template>
    </CollapsibleMenu>
  </li>
</template>
