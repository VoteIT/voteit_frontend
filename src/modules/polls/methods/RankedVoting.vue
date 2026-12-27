<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'

import ButtonWithDropdown from '@/components/ButtonWithDropdown.vue'
import useProposalStore from '@/modules/proposals/useProposalStore'
import type { Proposal } from '@/modules/proposals/types'
import VoteProposal from '@/modules/proposals/VoteProposal.vue'

import { Poll } from '../types'
import { RankedVote } from './types'
import { pollPlugins } from '../registry'

const props = defineProps<{
  disabled?: boolean
  poll: Poll
  proposals: Proposal[]
}>()

const model = defineModel<RankedVote>()

const { t } = useI18n()
const { getProposals } = useProposalStore()

const pollMethod = computed(() => pollPlugins.getPlugin(props.poll.method_name))

const ranking = shallowRef<number[]>([...(model.value?.ranking ?? [])])

const selectionRange = computed(
  () =>
    pollMethod.value?.getSelectionRange?.(props.poll.settings) ?? {
      min: 1,
      max: null
    }
)

const missingProposals = computed(() => {
  const len = ranking.value.length
  const { min } = selectionRange.value
  if (min && len < min) return min - len
})

const surplusProposals = computed(() => {
  const len = ranking.value.length
  const { max } = selectionRange.value
  if (max && len > max) return len - max
})
const isValid = computed(
  () => !missingProposals.value && !surplusProposals.value
)

function setRanking(pks: number[]) {
  if (props.disabled) return
  ranking.value = pks
  model.value = isValid.value ? { ranking: pks } : undefined
}

function clearSelected(proposal: Proposal) {
  setRanking(ranking.value.filter((pk) => pk !== proposal.pk))
}

/** Insert at, or move to, a position (from 1), by default last. The others keep their order. */
function selectAs(proposal: Proposal, position = ranking.value.length + 1) {
  const pks = ranking.value.filter((pk) => pk !== proposal.pk)
  pks.splice(position - 1, 0, proposal.pk)
  setRanking(pks)
}

const rankedProposals = computed(() => getProposals(ranking.value))

const validHelpText = computed(() => {
  if (missingProposals.value)
    return {
      text: t('poll.dutt.minHelpText', missingProposals.value),
      type: 'warning' as const
    }
  if (surplusProposals.value)
    return {
      text: t('poll.dutt.maxHelpText', surplusProposals.value),
      type: 'warning' as const
    }
  return { text: t('poll.dutt.validVoteHelpText'), type: 'success' as const }
})
</script>

<template>
  <div v-if="disabled && rankedProposals.length" id="scottish-stv-voting">
    <!-- If already voted -->
    <VoteProposal
      v-for="p in rankedProposals"
      :key="p.pk"
      :proposal="p"
      class="mb-4"
    >
      <template #top>
        <div class="float-right">
          <span class="number">
            {{ ranking.indexOf(p.pk) + 1 }}
          </span>
        </div>
      </template>
    </VoteProposal>
  </div>
  <div v-else id="scottish-stv-voting">
    <VoteProposal v-for="p in proposals" :key="p.pk" :proposal="p" class="mb-4">
      <template #vote>
        <div class="text-center">
          <ButtonWithDropdown
            :color="ranking.includes(p.pk) ? 'success' : 'primary'"
            :disabled="disabled"
            :menu-label="$t('poll.rankingSelectPosition')"
            :text="
              ranking.includes(p.pk)
                ? `${$t('poll.rankingSelectedAs')} ${ranking.indexOf(p.pk) + 1}`
                : `${$t('poll.rankingSelectAs')} ${ranking.length + 1}`
            "
            variant="flat"
            @click="ranking.includes(p.pk) ? clearSelected(p) : selectAs(p)"
          >
            <template v-if="ranking.some((pk) => pk !== p.pk)" #default>
              <v-list>
                <template v-for="(pk, index) in ranking" :key="pk">
                  <v-list-item
                    v-if="pk !== p.pk"
                    :title="`${$t('poll.rankingSelectAs')} ${index + 1}`"
                    @click="selectAs(p, index + 1)"
                  />
                </template>
              </v-list>
            </template>
          </ButtonWithDropdown>
        </div>
      </template>
    </VoteProposal>
    <v-alert v-if="!disabled && validHelpText" v-bind="validHelpText" />
  </div>
</template>

<style lang="sass">
@keyframes bounce-in
  0%
    transform: scale(1) rotate(0)
  50%
    transform: scale(1.3) rotate(6deg)
  100%
    transform: scale(1) rotate(0)

#scottish-stv-voting
  .header p
    white-space: pre-wrap

  .proposal
    position: relative
    &[data-draggable]
      cursor: grab

  .number
    display: inline-block
    text-align: center
    border-radius: 50%
    width: 23px
    height: 23px
    background-color: rgb(var(--v-theme-success))
    animation: bounce-in .3s
</style>
