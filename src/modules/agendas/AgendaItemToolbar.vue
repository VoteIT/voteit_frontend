<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'

import DropdownMenu from '@/components/DropdownMenu.vue'
import WorkflowState from '@/components/WorkflowState.vue'
import { MenuItem } from '@/utils/types'

import MeetingToolbar from '../meetings/MeetingToolbar.vue'
import useMeeting from '../meetings/useMeeting'
import usePollStore from '../polls/usePollStore'
import { isPollable } from '../proposals/constants'
import useProposalStore from '../proposals/useProposalStore'

import AddProposalButton from './AddProposalButton.vue'
import AgendaFilters from './AgendaFilters.vue'
import AllowProposalsSwitch from './AllowProposalsSwitch.vue'
import { agendaItemType } from './contentTypes'
import { AgendaItem, AgendaTab } from './types'
import useAgendaItem from './useAgendaItem'
import useAgendaUnread from './useAgendaUnread'
import useAllowProposals from './useAllowProposals'
import { getAgendaItemRoute } from './utils'

/** Height of the tabs, and of the controls when they're below */
const ROW_HEIGHT = 48

const props = defineProps<{
  agendaItem: AgendaItem
  currentTab: AgendaTab
  menuItems: MenuItem[]
  tabs: AgendaTab[]
}>()

const emit = defineEmits<{ selectTab: [tab: AgendaTab] }>()

const { t } = useI18n()
const { lgAndDown, xs } = useDisplay()
const { meeting } = useMeeting(() => props.agendaItem.meeting)
const { countAiUnvotedPolls } = usePollStore()
const { anyAiProposal } = useProposalStore()

const { canAddPoll, canChangeAgendaItem, nextAgendaItem, previousAgendaItem } =
  useAgendaItem(() => props.agendaItem.pk)
const { unreadCount } = useAgendaUnread(() => props.agendaItem.pk)
const { allowProposals, saving, setAllowProposals } = useAllowProposals(
  () => props.agendaItem.pk
)

/** Stepping through the agenda stays on the same tab */
function getNavigationProps(label: string, ai?: AgendaItem) {
  const title = ai ? `${label}: ${ai.title}` : label
  return {
    'aria-label': title,
    disabled: !ai,
    title,
    to: ai && getAgendaItemRoute(ai, meeting.value, props.currentTab),
    // The route is active when only the tab differs, which isn't worth showing
    active: false
  }
}
const previousProps = computed(() =>
  getNavigationProps(t('navigation.previous'), previousAgendaItem.value)
)
const nextProps = computed(() =>
  getNavigationProps(t('navigation.next'), nextAgendaItem.value)
)

function getTabTitle(tab: AgendaTab) {
  switch (tab) {
    case 'overview':
      return t('agenda.tabs.overview')
    case 'documents':
      return t('agenda.tabs.documents')
    case 'proposals':
      return t('agenda.tabs.proposals')
    case 'polls':
      return t('agenda.tabs.polls')
  }
}

/** What awaits the user on a tab */
function getTabBadge(tab: AgendaTab) {
  switch (tab) {
    case 'proposals':
      return {
        content: unreadCount.value,
        title: t('agenda.newCount', unreadCount.value)
      }
    case 'polls': {
      const count = countAiUnvotedPolls(props.agendaItem.pk)
      return { content: count, title: t('poll.unvotedCount', count) }
    }
  }
}
const tabItems = computed(() =>
  props.tabs.map((tab) => ({
    badge: getTabBadge(tab),
    title: getTabTitle(tab),
    value: tab
  }))
)

const hasPollableProposals = computed(() =>
  anyAiProposal(props.agendaItem.pk, isPollable)
)

/** The proposal controls only fit beside the tabs on really wide screens */
const controlsBelow = computed(
  () => props.currentTab === 'proposals' && lgAndDown.value
)

/** Text buttons shrink to their icon on phones */
function getButtonProps(icon: string, text: string) {
  return xs.value
    ? { 'aria-label': text, icon, size: 'small', title: text }
    : { prependIcon: icon, text }
}

/** The switch has no room in the toolbar on phones, so it's in the menu there */
const allMenuItems = computed<MenuItem[]>(() => {
  if (!xs.value || !canChangeAgendaItem.value) return props.menuItems
  return [
    {
      disabled: saving.value,
      onClick: () => setAllowProposals(!allowProposals.value),
      prependIcon: allowProposals.value
        ? 'mdi-checkbox-marked'
        : 'mdi-checkbox-blank-outline',
      title: t('agenda.allowProposals')
    },
    ...props.menuItems
  ]
})
</script>

<template>
  <MeetingToolbar
    :extension-height="controlsBelow ? 2 * ROW_HEIGHT : ROW_HEIGHT"
  >
    <v-btn icon="mdi-chevron-left" variant="text" v-bind="previousProps" />
    <v-btn icon="mdi-chevron-right" variant="text" v-bind="nextProps" />
    <v-toolbar-title class="agenda-item-title ms-2" :text="agendaItem.title" />
    <WorkflowState
      :key="agendaItem.pk"
      :admin="canChangeAgendaItem"
      class="flex-shrink-0 ml-3"
      :content-type="agendaItemType"
      :object="agendaItem"
    />
    <v-spacer />
    <DropdownMenu :items="allMenuItems" />
    <template #extension>
      <div
        class="d-flex w-100"
        :class="controlsBelow ? 'flex-column' : 'align-center'"
      >
        <v-tabs
          class="agenda-item-tabs"
          :height="ROW_HEIGHT"
          :model-value="currentTab"
          show-arrows
          @update:model-value="emit('selectTab', $event as AgendaTab)"
        >
          <v-tab
            v-for="{ badge, title, value } in tabItems"
            :key="value"
            :value="value"
          >
            {{ title }}
            <v-badge
              v-if="badge?.content"
              v-bind="badge"
              class="ml-2"
              color="primary"
              inline
            />
          </v-tab>
        </v-tabs>
        <v-spacer v-if="!controlsBelow" />
        <div
          v-if="currentTab === 'proposals'"
          :key="`proposal-controls-${agendaItem.pk}`"
          class="d-flex align-center flex-shrink-0 ga-2 px-2"
          :class="{ 'justify-end': controlsBelow }"
          :style="{ height: `${ROW_HEIGHT}px` }"
        >
          <AllowProposalsSwitch v-if="!xs" color="primary" />
          <AddProposalButton :agenda-id="agendaItem.pk" :icon-only="xs" />
          <AgendaFilters />
        </div>
        <v-btn
          v-else-if="currentTab === 'polls' && canAddPoll"
          class="flex-shrink-0 mr-2"
          color="primary"
          :disabled="!hasPollableProposals"
          :to="{ name: 'pollStartAI', params: { aid: agendaItem.pk } }"
          v-bind="getButtonProps('mdi-star-plus', $t('poll.new'))"
        />
      </div>
    </template>
  </MeetingToolbar>
</template>

<style lang="sass" scoped>
.agenda-item-title
  flex: 0 1 auto
  min-width: 0
// Let the tabs scroll instead of pushing the controls out
.agenda-item-tabs
  flex: 0 1 auto
  max-width: 100%
  min-width: 0
</style>
