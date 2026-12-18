<script lang="ts" setup>
import { computed } from 'vue'

import { ThemeColor } from '@/utils/types'
import useProposalStore from '@/modules/proposals/useProposalStore'
import ProposalCard from '@/modules/proposals/ProposalCard.vue'
import type { Proposal } from '@/modules/proposals/types'

import { SimpleChoice, SimplePoll } from './types'
import { simpleChoices } from './simple'

interface ProposalResult {
  proposal: Proposal
  choices: {
    key: string
    percentage?: number
    value: number
    btn: {
      variant: 'tonal' | 'flat'
      color: ThemeColor
      prependIcon: string
    }
  }[]
}

const props = defineProps<{
  abstainCount: number
  proposals: number[]
  result: NonNullable<SimplePoll['result']>
}>()

const { getProposals } = useProposalStore()

function getActiveChoice(pk: number): SimpleChoice | undefined {
  if (props.result.approved.includes(pk)) return SimpleChoice.Yes
  if (props.result.denied.includes(pk)) return SimpleChoice.No
}

function transformResult(proposal: Proposal): ProposalResult {
  const pk = proposal.pk
  const result = props.result.results[pk]
  const total = result[SimpleChoice.Yes] + result[SimpleChoice.No]
  const activeChoice = getActiveChoice(pk)

  return {
    proposal,
    choices: simpleChoices.map((c) => {
      const isAbstain = c.value === SimpleChoice.Abstain
      // Add poll abstain_count to abstains
      const value = isAbstain
        ? result[c.value] + props.abstainCount
        : result[c.value]
      return {
        key: c.value,
        percentage: isAbstain ? undefined : Math.round((value / total) * 100),
        value,
        btn: {
          variant: activeChoice === c.value ? 'flat' : 'tonal',
          color: c.color,
          prependIcon: c.icon
        }
      }
    })
  }
}

const results = computed(() =>
  getProposals(props.proposals).map(transformResult)
)
</script>

<template>
  <div>
    <ProposalCard
      v-for="{ choices, proposal } in results"
      :key="proposal.pk"
      :p="proposal"
      readOnly
      class="my-4"
    >
      <template #bottom-right>
        <div class="d-flex flex-wrap justify-end ga-1">
          <v-btn
            v-for="{ btn, key, percentage, value } in choices"
            :key="key"
            readonly
            v-bind="btn"
          >
            {{ value }}
            <small v-if="percentage" class="ml-1"> ({{ percentage }}%) </small>
          </v-btn>
        </div>
      </template>
    </ProposalCard>
  </div>
</template>
