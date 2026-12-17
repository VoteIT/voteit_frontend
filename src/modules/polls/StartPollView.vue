<script lang="ts" setup>
import { computed, ref, shallowRef, toRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { dialogAlert, slugify, stripHTML } from '@/utils'
import { ThemeColor } from '@/utils/types'

import useErrorHandler from '@/composables/useErrorHandler'

import usePermission from '@/composables/usePermission'

import useAgenda from '../agendas/useAgenda'
import useAgendaItem from '../agendas/useAgendaItem'
import useMeeting from '../meetings/useMeeting'
import useMeetingTitle from '../meetings/useMeetingTitle'
import useProposalStore from '../proposals/useProposalStore'
import { isDiffProposal, Proposal, ProposalState } from '../proposals/types'
import { isPollable } from '../proposals/constants'

import { Conditional, PollBaseSettings, PollCriteria } from './methods/types'
import type { PollStartData } from './methods/types'
import { translateCriteria } from './methods/utils'
import type { Poll } from './types'
import { canAddPoll } from './rules'
import { pollType } from './contentTypes'
import { PollPlugin, pollPlugins } from './registry'
import ProposalSelect from './ProposalSelect.vue'
import StartPollForm from './StartPollForm.vue'
import Tag from '@/components/Tag.vue'

const props = defineProps<{
  meetingId: number
  agendaId?: number
}>()

const { t } = useI18n()
const router = useRouter()
const { getAiProposals } = useProposalStore()
const meetingId = toRef(props, 'meetingId')
const { isModerator, meetingRoute } = useMeeting(meetingId)
const { agenda } = useAgenda(meetingId)
const { agendaItem, meetingAndAiOngoing, nextPollTitle } = useAgendaItem(
  () => props.agendaId ?? NaN
)
const { handled } = useErrorHandler({ target: 'dialog' })

usePermission(isModerator, { to: meetingRoute }) // TODO canAddPoll might be different in the future

useMeetingTitle(meetingId, t('poll.start'))

const selectedProposalIds = shallowRef<number[]>([])
function getPollableProposals(agendaItem: number) {
  return getAiProposals(agendaItem, isPollable)
}
const pollableAgendaItems = computed(() =>
  agenda.value
    .filter((ai) => canAddPoll(ai) && getPollableProposals(ai.pk).length)
    .map((ai) => ({
      ai,
      to: props.agendaId
        ? undefined
        : { name: 'pollStartAI', params: { aid: ai.pk } },
      subtitle: t('proposal.proposalCount', getPollableProposals(ai.pk).length),
      title: ai.title
    }))
)
const availableProposals = computed(() =>
  props.agendaId ? getPollableProposals(props.agendaId) : []
)
const publishedProposals = computed(() =>
  availableProposals.value.filter((p) => p.state === ProposalState.Published)
)
// Approved, denied or in another vote: listed apart, in a dropdown
function isOtherProposal(p: Proposal) {
  return p.state !== ProposalState.Published
}
function getOtherTitle(selected: number, count: number) {
  return t('poll.otherStateProposals', { selected, count }, count)
}
// Diff proposals have a plain text body
function getProposalText(p: Proposal) {
  return isDiffProposal(p) ? p.body : stripHTML(p.body)
}
const selectedProposals = computed(() =>
  availableProposals.value.filter((p) =>
    selectedProposalIds.value.includes(p.pk)
  )
)

// Toggles published proposals only, keeping any picked from the dropdown
function toggleAll() {
  const published = publishedProposals.value.map((p) => p.pk)
  const others = selectedProposalIds.value.filter(
    (pk) => !published.includes(pk)
  )
  const allSelected = published.every((pk) =>
    selectedProposalIds.value.includes(pk)
  )
  selectedProposalIds.value = allSelected ? others : [...others, ...published]
}

const pickMethod = ref(false)

function getCriterionProps(value: boolean | typeof Conditional) {
  if (value === Conditional) return { icon: 'mdi-help-circle' }
  if (value) return { color: 'success', icon: 'mdi-check-circle' }
  return { color: 'warning', icon: 'mdi-close-circle' }
}

function annotateCriterion(criterion: PollPlugin['criterion']) {
  return Object.entries(criterion).map(([criteria, value]) => {
    return {
      criteria,
      value,
      ...translateCriteria(criteria as PollCriteria, t),
      ...getCriterionProps(value)
    }
  })
}
const availableMethods = computed(() =>
  pollPlugins
    .getAvailableMethods(selectedProposals.value.length)
    .map((m) => ({ ...m, criterion: annotateCriterion(m.criterion) }))
)

const methodSelected = ref<Poll['method_name'] | null>(null)
const methodSelectedPlugin = computed(() =>
  pollPlugins.getPlugin(methodSelected.value || '')
)
const methodSettings = ref<PollBaseSettings>({
  title: '',
  p_ord: 'c',
  withheld_result: false
})
watch(methodSelected, (name) => {
  if (!name) return
  const initial =
    methodSelectedPlugin.value?.getDefaultSettings?.(
      selectedProposals.value.length
    ) || {}
  methodSettings.value = {
    ...initial,
    title: nextPollTitle.value,
    p_ord: 'c',
    withheld_result: false
  }
})

async function createPoll(
  poll: Pick<PollStartData, 'p_ord' | 'settings' | 'title' | 'withheld_result'>,
  start = false
) {
  if (!props.agendaId || !methodSelected.value) return
  if (!pollPlugins.getPlugin(methodSelected.value))
    return dialogAlert(
      `${methodSelected.value} not implemented`,
      ThemeColor.Warning
    )
  const pollData: PollStartData = {
    ...poll,
    agenda_item: props.agendaId,
    meeting: meetingId.value,
    proposals: [...selectedProposalIds.value],
    method_name: methodSelected.value,
    start
  }
  await handled(async () => {
    const data = await pollType.api.add(pollData)
    router.push({
      name: 'poll',
      params: { pid: data.pk, pslug: slugify(data.title) }
    })
  })
}

watch(
  () => props.agendaId,
  () => {
    pickMethod.value = false
    selectedProposalIds.value = []
  }
)
</script>

<template>
  <v-row id="start-poll">
    <v-col lg="8" offset-lg="2">
      <header class="mb-4">
        <h1>{{ $t('poll.start') }}</h1>
      </header>
      <div class="d-flex mb-2">
        <h2 class="flex-grow-1">
          {{ $t('step', 1) }}: {{ $t('poll.selectAgendaItem') }}
        </h2>
        <v-fade-transition>
          <v-btn
            v-if="agendaId"
            prepend-icon="mdi-undo-variant"
            size="small"
            :text="$t('poll.selectAgendaItem')"
            :to="{ name: 'pollStart' }"
            variant="tonal"
          />
        </v-fade-transition>
      </div>
      <v-alert
        class="mt-4"
        v-if="!pollableAgendaItems.length"
        type="info"
        :text="$t('poll.noPollableAgendaItems')"
      />
      <v-list>
        <v-list-item
          v-show="!agendaId || agendaId === ai.pk"
          v-for="{ ai, ...props } in pollableAgendaItems"
          :key="ai.pk"
          v-bind="props"
        />
      </v-list>
      <template v-if="agendaId">
        <div class="d-flex my-2">
          <h2 class="flex-grow-1">
            {{ $t('step', 2) }}: {{ $t('poll.pickProposals') }}
          </h2>
          <v-fade-transition>
            <v-btn
              v-if="pickMethod"
              prepend-icon="mdi-undo-variant"
              size="small"
              :text="$t('poll.pickProposals')"
              variant="tonal"
              @click="pickMethod = false"
            />
          </v-fade-transition>
        </div>
        <v-list v-if="pickMethod" class="mb-4">
          <v-list-item
            v-for="p in selectedProposals"
            :key="p.pk"
            :subtitle="getProposalText(p)"
          >
            <template #title>
              <Tag :name="p.prop_id" />
            </template>
          </v-list-item>
        </v-list>
        <ProposalSelect
          v-else
          class="mb-4"
          :dropdown-filter="isOtherProposal"
          :dropdown-title="getOtherTitle"
          :proposals="availableProposals"
          v-model="selectedProposalIds"
        />
        <p v-if="!availableProposals.length">
          <em>{{ $t('poll.noAiPollableProposals') }}</em>
        </p>
        <div v-if="!pickMethod" class="btn-group mt-3">
          <v-btn
            v-if="publishedProposals.length"
            color="primary"
            prepend-icon="mdi-check-all"
            :text="$t('all')"
            variant="flat"
            @click="toggleAll"
          />
          <v-btn
            color="primary"
            :disabled="!selectedProposals.length"
            prepend-icon="mdi-arrow-right-bold"
            :text="$t('navigation.continue')"
            variant="flat"
            @click="pickMethod = true"
          />
        </div>
      </template>
      <template v-if="pickMethod">
        <h2 class="my-2">{{ $t('step', 3) }}: {{ $t('poll.chooseMethod') }}</h2>
        <v-expansion-panels v-model="methodSelected">
          <v-expansion-panel
            v-for="{ criterion, ...method } in availableMethods"
            :key="method.id"
            :title="method.getName(t)"
            :value="method.id"
          >
            <template #text>
              <v-alert
                class="my-4"
                type="info"
                :icon="method.discouraged && 'mdi-alert-decagram'"
              >
                {{ method.getDescription(t) }}
              </v-alert>
              <h3 class="my-2">Valkriterier</h3>
              <v-tooltip
                v-for="{
                  criteria,
                  color,
                  description,
                  icon,
                  title
                } in criterion"
                :key="criteria"
                location="top"
              >
                <template #activator="{ props }">
                  <v-chip class="ma-1" :color="color" v-bind="props">
                    <v-icon start :icon="icon" />
                    {{ title }}
                  </v-chip>
                </template>
                <div style="max-width: 200px">
                  {{ description }}
                </div>
              </v-tooltip>
              <h3 class="my-2">
                {{ $t('options') }}
              </h3>
              <StartPollForm
                :allow-start="meetingAndAiOngoing"
                :create-handler="createPoll"
                :poll-method="method"
                :proposals="selectedProposals.length"
                :title="nextPollTitle"
              />
            </template>
          </v-expansion-panel>
        </v-expansion-panels>
      </template>
      <v-alert
        v-if="agendaItem && !meetingAndAiOngoing"
        class="mt-2"
        :text="$t('poll.cantStartWithoutOngoing')"
        type="info"
      />
    </v-col>
  </v-row>
</template>
