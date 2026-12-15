<script setup lang="ts">
import { computed, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Dropdown from '@/components/Dropdown.vue'
import useErrorHandler from '@/composables/useErrorHandler'
import { isPollable } from '../proposals/constants'
import { Proposal, ProposalState } from '../proposals/types'
import useProposalStore from '../proposals/useProposalStore'

import { pollType } from './contentTypes'
import { pollPlugins } from './registry'
import type { Poll } from './types'
import { acceptsProposalCount } from './utils'
import PollFormFields from './PollFormFields.vue'
import ProposalSelect from './ProposalSelect.vue'

const props = defineProps<{
  poll: Poll
}>()

const emit = defineEmits<{
  (e: 'done'): void
}>()

const { t } = useI18n()
const { getAiProposals } = useProposalStore()
const { clearErrors, fieldErrors, handled } = useErrorHandler()

const pollMethod = computed(() => pollPlugins.getPlugin(props.poll.method_name))

// Settings components edit their model in place, so they get a copy rather
// than the stored poll's settings
const data = shallowReactive({
  p_ord: props.poll.p_ord,
  settings: structuredClone(props.poll.settings),
  title: props.poll.title,
  withheld_result: props.poll.withheld_result
})
const selectedProposals = shallowRef([...props.poll.proposals])

const availableProposals = computed(() =>
  getAiProposals(
    props.poll.agenda_item,
    (p) => isPollable(p) || props.poll.proposals.includes(p.pk)
  )
)
// Approved, denied or in another vote, and not in this poll: listed apart
function isOtherProposal(p: Proposal) {
  return (
    p.state !== ProposalState.Published && !props.poll.proposals.includes(p.pk)
  )
}
function getOtherTitle(selected: number, count: number) {
  return t('poll.otherStateProposals', { selected, count }, count)
}

function proposalCountRule(value: number[]) {
  if (!pollMethod.value || acceptsProposalCount(pollMethod.value, value.length))
    return true
  const { proposalsMax: max, proposalsMin: min } = pollMethod.value
  if (min === max) return t('poll.proposalCountExact', min)
  if (max) return t('poll.proposalCountRange', { min, max })
  return t('poll.proposalCountMin', min)
}

// Errors without a field of their own in the form
const FIELDS = new Set(['p_ord', 'proposals', 'title', 'withheld_result'])
const otherErrors = computed(() =>
  Object.entries(fieldErrors.value)
    .filter(([field]) => !FIELDS.has(field))
    .flatMap(([, msgs]) => msgs ?? [])
)

// Server errors are about what was sent, so drop them once anything changes
watch([data, selectedProposals], clearErrors, { deep: true })

// Collapsed unless the selection needs attention
const proposalsOpen = shallowRef(
  proposalCountRule(selectedProposals.value) !== true
)
watch(
  () => fieldErrors.value.proposals,
  (errors) => {
    if (errors) proposalsOpen.value = true
  }
)

function getChanges(): Partial<Poll> {
  const changes: Partial<Poll> = {}
  if (data.title !== props.poll.title) changes.title = data.title
  if (data.p_ord !== props.poll.p_ord) changes.p_ord = data.p_ord
  if (data.withheld_result !== props.poll.withheld_result)
    changes.withheld_result = data.withheld_result
  if (JSON.stringify(data.settings) !== JSON.stringify(props.poll.settings))
    changes.settings = data.settings
  const proposals = new Set(selectedProposals.value)
  if (
    proposals.size !== props.poll.proposals.length ||
    props.poll.proposals.some((pk) => !proposals.has(pk))
  )
    changes.proposals = [...proposals]
  return changes
}

const working = shallowRef(false)

async function save() {
  const changes = getChanges()
  if (!Object.keys(changes).length) return emit('done')
  working.value = true
  const saved = await handled(() => pollType.api.patch(props.poll.pk, changes))
  working.value = false
  if (saved) emit('done')
}
</script>

<template>
  <v-form
    v-if="pollMethod"
    validate-on="input eager"
    v-slot="{ isValid }"
    @submit.prevent="save"
  >
    <v-alert
      class="mb-4"
      :text="$t('poll.methodNotChangeable')"
      :title="$t('poll.methodTitle', { method: pollMethod.getName(t) })"
      type="info"
    />
    <Dropdown
      eager
      v-model="proposalsOpen"
      :title="
        $t(
          'poll.selectedOfProposals',
          {
            selected: selectedProposals.length,
            count: availableProposals.length
          },
          availableProposals.length
        )
      "
    >
      <ProposalSelect
        class="my-2"
        :error-messages="fieldErrors.proposals"
        :dropdown-filter="isOtherProposal"
        :dropdown-title="getOtherTitle"
        :proposals="availableProposals"
        :rules="[proposalCountRule]"
        v-model="selectedProposals"
      />
    </Dropdown>
    <h3 class="mt-4 mb-2">{{ $t('options') }}</h3>
    <PollFormFields
      :errors="fieldErrors"
      :poll-method="pollMethod"
      :proposals="selectedProposals.length"
      v-model:p-ord="data.p_ord"
      v-model:settings="data.settings"
      v-model:title="data.title"
      v-model:withheld-result="data.withheld_result"
    />
    <v-alert
      v-if="otherErrors.length"
      class="mb-4"
      density="compact"
      :text="otherErrors.join(' ')"
      type="error"
      variant="tonal"
    />
    <div class="d-flex justify-end ga-1">
      <v-btn :text="$t('cancel')" variant="text" @click="emit('done')" />
      <v-btn
        color="primary"
        :disabled="!isValid.value"
        :loading="working"
        prepend-icon="mdi-check"
        :text="$t('save')"
        type="submit"
        variant="flat"
      />
    </div>
  </v-form>
</template>
