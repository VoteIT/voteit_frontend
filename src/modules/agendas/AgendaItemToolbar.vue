<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDisplay } from 'vuetify'

import DropdownMenu from '@/components/DropdownMenu.vue'
import WorkflowState from '@/components/WorkflowState.vue'
import { MenuItem } from '@/utils/types'

import MeetingToolbar from '../meetings/MeetingToolbar.vue'
import useMeeting from '../meetings/useMeeting'
import { isPollable } from '../proposals/constants'
import AddProposalModal from '../proposals/AddProposalModal.vue'
import useProposalStore from '../proposals/useProposalStore'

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
const { anyAiProposal } = useProposalStore()

const {
  canAddPoll,
  canAddProposal,
  canChangeAgendaItem,
  nextAgendaItem,
  previousAgendaItem,
  proposalBlockReason
} = useAgendaItem(() => props.agendaItem.pk)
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

const tProposalBlockReason = computed(() => {
  switch (proposalBlockReason.value) {
    case 'blocked':
      return t('agenda.proposalBlocked.blocked')
    case 'closed':
      return t('agenda.proposalBlocked.closed')
    case 'nonProposer':
      return t('agenda.proposalBlocked.nonProposer')
  }
})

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
          <v-tab v-for="tab in tabs" :key="tab" :value="tab">
            {{ getTabTitle(tab) }}
            <v-badge
              v-if="tab === 'proposals' && unreadCount"
              class="ml-2"
              color="primary"
              :content="unreadCount"
              inline
              :title="$t('agenda.newCount', unreadCount)"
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
          <!-- The dialog opens from here, but shouldn't look like a toolbar -->
          <v-defaults-provider v-if="canAddProposal" root>
            <AddProposalModal>
              <template #activator="{ props: activatorProps }">
                <v-btn
                  color="primary"
                  variant="flat"
                  v-bind="{
                    ...getButtonProps(
                      agendaItem.block_proposals
                        ? 'mdi-lock-outline'
                        : 'mdi-text-box-plus-outline',
                      $t('proposal.add')
                    ),
                    ...activatorProps
                  }"
                />
              </template>
            </AddProposalModal>
          </v-defaults-provider>
          <v-btn
            v-else
            v-tooltip="tProposalBlockReason"
            color="primary"
            v-bind="
              getButtonProps('mdi-text-box-plus-outline', $t('proposal.add'))
            "
          />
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
