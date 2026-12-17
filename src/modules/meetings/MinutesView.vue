<script setup lang="ts">
import { dialogAlert, orderBy } from '@/utils'
import {
  computed,
  reactive,
  ref,
  shallowRef,
  toRef,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'

import useCopyRichText from '@/composables/useCopyRichText'
import useErrorHandler from '@/composables/useErrorHandler'
import CheckboxMultipleSelect from '@/components/inputs/CheckboxMultipleSelect.vue'
import Richtext from '@/components/Richtext.vue'
import Tag from '@/components/Tag.vue'
import User from '@/components/User.vue' // TS plugin shows as never read, but component is used in template

import useAgenda from '../agendas/useAgenda'
import { AgendaBody, AgendaState } from '../agendas/types'
import { agendaItemType } from '../agendas/contentTypes'
import { proposalType } from '../proposals/contentTypes'
import { Proposal, ProposalState, isDiffProposal } from '../proposals/types'
import useProposalStore from '../proposals/useProposalStore'
import { PROPOSAL_STATE_ORDER } from '../proposals/constants'
import { isUnresolved } from '../proposals/utils'

import useMeeting from './useMeeting'
import useMeetingTitle from './useMeetingTitle'
import useGroupStore from './useGroupStore'

const props = defineProps<{
  meetingId: number
}>()

const PROPOSAL_ORDERING = {
  created: 'created',
  modified: ['modified', 'created']
} as const

const AGENDA_STATE_ODER = [
  AgendaState.Upcoming,
  AgendaState.Ongoing,
  AgendaState.Closed,
  AgendaState.Archived
]

const SETTING_DEFAULTS = {
  documents: {
    proposalOrder: 'created',
    showAgendaBody: false,
    showMeetingBody: true,
    showUnresolvedWarning: false,
    proposalStates: [...PROPOSAL_STATE_ORDER],
    agendaStates: [...AGENDA_STATE_ODER],
    unresolvedStates: 'all'
  },
  minutes: {
    proposalOrder: 'modified',
    showAgendaBody: false,
    showMeetingBody: false,
    showUnresolvedWarning: true,
    proposalStates: [ProposalState.Approved],
    agendaStates: [...AGENDA_STATE_ODER],
    unresolvedStates: 'all'
  },
  remaining: {
    proposalOrder: 'created',
    showAgendaBody: false,
    showMeetingBody: false,
    showUnresolvedWarning: false,
    proposalStates: [ProposalState.Published, ProposalState.Voting],
    agendaStates: [AgendaState.Upcoming, AgendaState.Ongoing],
    unresolvedStates: true
  }
} as const

const { t } = useI18n()
const meetingId = toRef(props, 'meetingId')
const { isFinishedMeeting, meeting } = useMeeting(meetingId)
const { agenda } = useAgenda(meetingId)
const { getAiProposals } = useProposalStore()
const groupStore = useGroupStore()
const { handled } = useErrorHandler({ target: 'dialog' })
const { copied, copy, isSupported: canCopy } = useCopyRichText()

const documentEl = useTemplateRef('documentEl')

async function copyDocument() {
  if (!documentEl.value) return
  try {
    await copy(documentEl.value)
  } catch {
    dialogAlert(
      canCopy ? t('minutes.copyFailed') : t('minutes.copyUnsupported')
    )
  }
}

const baseSetting = ref<keyof typeof SETTING_DEFAULTS | null>(null)
useMeetingTitle(
  meetingId,
  computed(() =>
    baseSetting.value === 'minutes'
      ? t('minutes.minutes')
      : t('minutes.documents')
  )
)

const settings = reactive({
  proposalOrder: 'created' as keyof typeof PROPOSAL_ORDERING,
  showAgendaBody: false,
  showAuthors: true,
  showMeetingBody: false,
  showProposalTag: true,
  showSeparators: true,
  showUnresolvedWarning: false,
  proposalStates: [] as ProposalState[],
  agendaStates: [] as AgendaState[],
  unresolvedStates: 'all' as 'all' | boolean
})
watch(baseSetting, (type) => {
  // If baseSetting changes, all settings should be reset to those defaults
  if (type) Object.assign(settings, SETTING_DEFAULTS[type])
})

// Agenda bodies may be large, so they're fetched on demand. Kept here, since
// the agenda store drops bodies when leaving an agenda_item channel.
const agendaBodies = shallowRef<Map<number, string> | null>(null)
const loadingBodies = ref(false)

async function loadAgendaBodies() {
  if (agendaBodies.value || loadingBodies.value) return
  const meeting = meetingId.value
  loadingBodies.value = true
  const items = await handled(() =>
    agendaItemType.api.list<AgendaBody[]>({ meeting })
  )
  if (meeting !== meetingId.value) return // Response for a meeting we left
  loadingBodies.value = false
  if (items) agendaBodies.value = new Map(items.map((ai) => [ai.pk, ai.body]))
  else settings.showAgendaBody = false
}

watch(
  () => settings.showAgendaBody,
  (show) => {
    if (show) loadAgendaBodies()
  }
)
watch(meetingId, () => {
  agendaBodies.value = null
  loadingBodies.value = false
  if (settings.showAgendaBody) loadAgendaBodies()
})

const proposalStateSettings = {
  options: Object.fromEntries(
    PROPOSAL_STATE_ORDER.map((state) => [
      state,
      proposalType.sm.getState(state).translate(t, 2)
    ])
  )
}

const agendaStateSettings = {
  options: Object.fromEntries(
    AGENDA_STATE_ODER.map((state) => [
      state,
      agendaItemType.sm.getState(state).translate(t, 2)
    ])
  )
}

function unresolvedAIFilter(ai: {
  hasUnresolved: boolean
  state: AgendaState
}) {
  if (!settings.agendaStates.includes(ai.state)) return false
  if (settings.unresolvedStates === 'all') return true
  return ai.hasUnresolved === settings.unresolvedStates
}

const annotatedAgenda = computed(() => {
  return agenda.value
    .map(({ pk, state, title }) => {
      const proposalStates = PROPOSAL_STATE_ORDER.map((state) => {
        const proposals = orderBy(
          getAiProposals(pk, (p) => p.state === state),
          PROPOSAL_ORDERING[settings.proposalOrder]
        )
        return {
          state,
          title: proposalType.sm.getState(state).translate(t, proposals.length),
          proposals
        }
      })
      return {
        body: settings.showAgendaBody ? agendaBodies.value?.get(pk) : undefined,
        hasUnresolved: proposalStates.some(
          ({ state, proposals }) => isUnresolved({ state }) && proposals.length
        ),
        pk,
        proposalStates: proposalStates.filter(
          ({ state, proposals }) =>
            settings.proposalStates.includes(state) && proposals.length
        ),
        state,
        title
      }
    })
    .filter(unresolvedAIFilter)
})

function getProposalBody(p: Proposal) {
  return isDiffProposal(p) ? p.body_diff_brief : p.body
}
</script>

<template>
  <div>
    <div class="text-center d-print-none">
      <v-btn-toggle
        mandatory
        variant="outlined"
        v-model="baseSetting"
        class="mb-1"
      >
        <v-btn
          prepend-icon="mdi-file-document"
          size="large"
          :text="$t('minutes.documents')"
          value="documents"
        />
        <v-btn
          prepend-icon="mdi-file-sign"
          size="large"
          :text="$t('minutes.minutes')"
          value="minutes"
        />
        <v-btn
          prepend-icon="mdi-file-clock"
          size="large"
          :text="$t('minutes.remaining')"
          value="remaining"
        />
      </v-btn-toggle>
    </div>
    <v-expand-transition>
      <v-sheet
        v-if="baseSetting"
        :border="true"
        rounded
        class="pa-4 d-print-none"
      >
        <h3>
          {{ $t('minutes.includeAgendaStates') }}
        </h3>
        <CheckboxMultipleSelect
          v-model="settings.agendaStates"
          :settings="agendaStateSettings"
        />
        <h3 class="mb-1">
          {{ $t('minutes.unresolvedProposals') }}
        </h3>
        <v-btn-toggle
          mandatory
          variant="outlined"
          v-model="settings.unresolvedStates"
          class="mb-4"
        >
          <v-btn prepend-icon="mdi-asterisk" :text="$t('all')" value="all" />
          <v-btn
            prepend-icon="mdi-alert"
            :text="$t('minutes.unresolved')"
            :value="true"
          />
          <v-btn
            prepend-icon="mdi-check-all"
            :text="$t('minutes.noUnresolved')"
            :value="false"
          />
        </v-btn-toggle>
        <h3>
          {{ $t('minutes.includeProposalStates') }}
        </h3>
        <CheckboxMultipleSelect
          v-model="settings.proposalStates"
          :settings="proposalStateSettings"
        />
        <h3 class="mb-1">
          {{ $t('minutes.proposalOrder') }}
        </h3>
        <v-btn-toggle
          mandatory
          variant="outlined"
          v-model="settings.proposalOrder"
          class="mb-4"
        >
          <v-btn
            prepend-icon="mdi-sort"
            :text="$t('created')"
            value="created"
          />
          <v-btn
            prepend-icon="mdi-sort"
            :text="$t('modified')"
            value="modified"
          />
        </v-btn-toggle>
        <v-switch
          color="primary"
          hide-details
          v-model="settings.showProposalTag"
          :label="$t('minutes.showProposalTag')"
        />
        <v-switch
          color="primary"
          hide-details
          v-model="settings.showAuthors"
          :label="$t('minutes.showAuthors')"
        />
        <v-switch
          color="primary"
          hide-details
          v-model="settings.showSeparators"
          :label="$t('minutes.showSeparators')"
        />
        <v-switch
          color="primary"
          hide-details
          v-model="settings.showMeetingBody"
          :label="$t('minutes.showMeetingBody')"
        />
        <v-switch
          color="primary"
          hide-details
          v-model="settings.showAgendaBody"
          :label="$t('minutes.showAIBody')"
          :loading="loadingBodies && settings.showAgendaBody"
        />
        <v-switch
          color="primary"
          hide-details
          v-model="settings.showUnresolvedWarning"
          :label="$t('minutes.showUnresolvedWarning')"
        />
        <div class="d-flex justify-end ga-1">
          <v-btn
            :color="copied ? 'success' : 'primary'"
            :disabled="loadingBodies && settings.showAgendaBody"
            :prepend-icon="copied ? 'mdi-check' : 'mdi-content-copy'"
            size="large"
            :text="copied ? $t('minutes.copied') : $t('minutes.copy')"
            variant="tonal"
            @click="copyDocument"
          />
          <v-btn
            color="primary"
            :disabled="loadingBodies && settings.showAgendaBody"
            prepend-icon="mdi-printer"
            size="large"
            :text="$t('minutes.print')"
            value="minutes"
            variant="flat"
            onclick="window.print()"
          />
        </div>
      </v-sheet>
    </v-expand-transition>
    <div v-if="baseSetting" ref="documentEl">
      <v-alert
        v-if="baseSetting === 'minutes' && !isFinishedMeeting"
        type="warning"
        class="my-2"
        :text="$t('minutes.warningMeetingNotFinished')"
      />
      <template v-if="meeting">
        <h1 class="mt-8">
          {{ meeting.title }}
        </h1>
        <p
          v-if="settings.showMeetingBody && meeting.body"
          v-html="meeting.body"
        ></p>
      </template>
      <div
        v-for="{
          body,
          hasUnresolved,
          pk,
          proposalStates,
          title
        } in annotatedAgenda"
        :key="pk"
      >
        <v-divider v-if="settings.showSeparators" class="my-4" />
        <div class="my-2 d-flex align-center">
          <h2 class="flex-grow-0">
            {{ title }}
          </h2>
          <v-tooltip
            v-if="settings.showUnresolvedWarning && hasUnresolved"
            location="bottom"
            :text="$t('minutes.warningAIUnresolved')"
          >
            <template #activator="{ props }">
              <v-icon v-bind="props" color="warning" size="large" class="ml-2">
                mdi-alert
              </v-icon>
            </template>
          </v-tooltip>
        </div>
        <Richtext v-if="body" :value="body" class="my-4" />
        <p v-if="!body && !proposalStates.length">
          <em>
            {{ $t('minutes.noInformation') }}
          </em>
        </p>
        <div v-for="{ proposals, state, title } in proposalStates" :key="state">
          <h3>
            {{ title }}
          </h3>
          <div v-for="p in proposals" :key="p.pk" class="my-3">
            <i18n-t
              v-if="settings.showAuthors"
              keypath="minutes.proposalMetaAuthor"
              tag="h4"
            >
              <template #tag v-if="settings.showProposalTag"
                ><Tag disabled :name="p.prop_id"
              /></template>
              <template v-if="p.meeting_group" #author>
                {{ groupStore.getMeetingGroup(p.meeting_group)?.title }}
              </template>
              <template v-else-if="p.author" #author>
                <User :pk="p.author" />
              </template>
            </i18n-t>
            <i18n-t
              v-else-if="settings.showProposalTag"
              keypath="minutes.proposalMeta"
              tag="h4"
            >
              <template #tag><Tag disabled :name="p.prop_id" /></template>
            </i18n-t>
            <div
              class="proposal-text-paragraph"
              v-html="getProposalBody(p)"
            ></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
