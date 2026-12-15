<script lang="ts" setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { dialogAlert, slugify } from '@/utils'
import { ThemeColor } from '@/utils/types'

import useErrorHandler from '@/composables/useErrorHandler'

import usePermission from '@/composables/usePermission'
import Dropdown from '@/components/Dropdown.vue'

import useAgenda from '../agendas/useAgenda'
import useAgendaItem from '../agendas/useAgendaItem'
import useMeeting from '../meetings/useMeeting'
import useMeetingTitle from '../meetings/useMeetingTitle'
import useProposalStore from '../proposals/useProposalStore'
import { ProposalState } from '../proposals/types'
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

const { t } = useI18n()
const router = useRouter()
const { getAiProposals } = useProposalStore()
const { isModerator, meetingRoute, meetingId } = useMeeting()
const { agenda } = useAgenda(meetingId)
const { agendaId, agendaItem, meetingAndAiOngoing, nextPollTitle } =
  useAgendaItem()
const { handled } = useErrorHandler({ target: 'dialog' })

usePermission(isModerator, { to: meetingRoute }) // TODO canAddPoll might be different in the future

useMeetingTitle(t('poll.start'))

// One model per ProposalSelect: an item group drops values it has no item for
const selectedPublishedIds = shallowRef<number[]>([])
const selectedOtherIds = shallowRef<number[]>([])
const selectedProposalIds = computed(() => [
  ...selectedPublishedIds.value,
  ...selectedOtherIds.value
])
function getPollableProposals(agendaItem: number) {
  return getAiProposals(agendaItem, isPollable)
}
const pollableAgendaItems = computed(() => {
  return agenda.value
    .filter((ai) => canAddPoll(ai) && getPollableProposals(ai.pk).length)
    .map((ai) => ({
      ai,
      to: { name: 'pollStartAI', params: { aid: ai.pk } },
      subtitle: t('proposal.proposalCount', getPollableProposals(ai.pk).length),
      title: ai.title
    }))
})
const availableProposals = computed(() => getPollableProposals(agendaId.value))
const publishedProposals = computed(() =>
  availableProposals.value.filter((p) => p.state === ProposalState.Published)
)
// Approved, denied or in another vote: listed apart, in a dropdown
const otherProposals = computed(() =>
  availableProposals.value.filter((p) => p.state !== ProposalState.Published)
)
const otherSelectedCount = computed(() => selectedOtherIds.value.length)
const otherProposalsOpen = ref(false)
const selectedProposals = computed(() =>
  availableProposals.value.filter((p) =>
    selectedProposalIds.value.includes(p.pk)
  )
)

// Toggles published proposals only, keeping any picked from the dropdown
function toggleAll() {
  selectedPublishedIds.value =
    selectedPublishedIds.value.length === publishedProposals.value.length
      ? []
      : publishedProposals.value.map((p) => p.pk)
}

const pickMethod = ref(false)
// Selected proposals stay in view while picking a method
watch(pickMethod, (value) => {
  if (value && otherSelectedCount.value) otherProposalsOpen.value = true
})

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
  if (!methodSelected.value) return
  if (!pollPlugins.getPlugin(methodSelected.value))
    return dialogAlert(
      `${methodSelected.value} not implemented`,
      ThemeColor.Warning
    )
  const pollData: PollStartData = {
    ...poll,
    agenda_item: agendaId.value,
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

watch(agendaId, () => {
  pickMethod.value = false
  otherProposalsOpen.value = false
  selectedPublishedIds.value = []
  selectedOtherIds.value = []
})
</script>

<template>
  <v-row id="start-poll">
    <v-col lg="8" offset-lg="2">
      <header class="mb-4">
        <h1>{{ $t('poll.start') }}</h1>
      </header>
      <h2 class="mb-2">
        {{ $t('step', 1) }}: {{ $t('poll.selectAgendaItem') }}
      </h2>
      <v-alert
        class="mt-4"
        v-if="!pollableAgendaItems.length"
        type="info"
        :text="$t('poll.noPollableAgendaItems')"
      />
      <v-list bg-color="transparent">
        <v-list-item
          v-show="!agendaId || agendaId === ai.pk"
          v-for="{ ai, ...bind } in pollableAgendaItems"
          :key="ai.pk"
          v-bind="bind"
        >
          <template #append v-if="agendaId === ai.pk">
            <v-btn
              size="small"
              variant="text"
              icon="mdi-close"
              :to="{ name: 'pollStart' }"
            />
          </template>
        </v-list-item>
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
        <ProposalSelect
          class="mb-4"
          :locked="pickMethod"
          :proposals="publishedProposals"
          v-model="selectedPublishedIds"
        />
        <Dropdown
          v-if="otherProposals.length && (!pickMethod || otherSelectedCount)"
          class="mb-4"
          :title="
            $t(
              'poll.otherStateProposals',
              { selected: otherSelectedCount, count: otherProposals.length },
              otherProposals.length
            )
          "
          v-model="otherProposalsOpen"
        >
          <ProposalSelect
            class="my-2"
            :locked="pickMethod"
            :proposals="otherProposals"
            v-model="selectedOtherIds"
          />
        </Dropdown>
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
