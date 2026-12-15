<script setup lang="ts">
import { computed, provide, shallowRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import type { ValidationRule } from 'vuetify'

import { UserPopupKey } from '@/injectionKeys'
import Dropdown from '@/components/Dropdown.vue'
import WorkflowState from '@/components/WorkflowState.vue'

import { proposalType } from '../proposals/contentTypes'
import type { Proposal } from '../proposals/types'
import ProposalSheet from '../proposals/ProposalSheet.vue'

const props = defineProps<{
  /** Proposals matching this are listed apart, in a dropdown */
  dropdownFilter?: (p: Proposal) => boolean
  dropdownTitle?: (selected: number, count: number) => string
  errorMessages?: string | string[]
  /** Show only the selected proposals, and don't allow changes */
  locked?: boolean
  proposals: Proposal[]
  rules?: ValidationRule[]
}>()

const selected = defineModel<number[]>({ required: true })

// A click anywhere on a proposal selects it
provide(UserPopupKey, false)

const [DefineItem, ReuseItem] = createReusableTemplate<{ p: Proposal }>()

const mainProposals = computed(() => {
  const filter = props.dropdownFilter
  return filter ? props.proposals.filter((p) => !filter(p)) : props.proposals
})
const dropdownProposals = computed(() => {
  const filter = props.dropdownFilter
  return filter ? props.proposals.filter(filter) : []
})
const dropdownSelectedCount = computed(
  () =>
    dropdownProposals.value.filter((p) => selected.value.includes(p.pk)).length
)
const dropdownOpen = shallowRef(false)
// Selected proposals stay in view while locked
watch(
  () => props.locked,
  (locked) => {
    if (locked && dropdownSelectedCount.value) dropdownOpen.value = true
  }
)
</script>

<template>
  <DefineItem v-slot="{ p }">
    <v-item :value="p.pk" v-slot="{ isSelected, toggle }">
      <v-expand-transition>
        <div
          v-show="!locked || isSelected"
          class="d-flex ga-1 proposal-select"
          :class="{
            isSelected,
            'cursor-pointer': !locked,
            'cursor-not-allowed': locked
          }"
          @click="!locked && toggle?.()"
        >
          <v-sheet
            class="selected-marker flex-shrink-0"
            :color="isSelected ? 'success' : 'secondary'"
            rounded
            width="16"
          />
          <ProposalSheet border class="flex-grow-1 sheet" :proposal="p">
            <template #actions>
              <WorkflowState right :content-type="proposalType" :object="p" />
            </template>
          </ProposalSheet>
        </div>
      </v-expand-transition>
    </v-item>
  </DefineItem>
  <v-input
    :error-messages="errorMessages"
    hide-details="auto"
    :model-value="selected"
    :rules="rules"
  >
    <!-- One group for both lists: a group drops values it has no item for -->
    <v-item-group
      class="d-flex flex-column ga-3 flex-grow-1"
      multiple
      v-model="selected"
    >
      <ReuseItem v-for="p in mainProposals" :key="p.pk" :p="p" />
      <!-- Eager, so its items stay registered with the group while closed -->
      <Dropdown
        v-if="dropdownProposals.length && (!locked || dropdownSelectedCount)"
        eager
        :title="
          dropdownTitle?.(dropdownSelectedCount, dropdownProposals.length)
        "
        v-model="dropdownOpen"
      >
        <div class="d-flex flex-column ga-3 my-2">
          <ReuseItem v-for="p in dropdownProposals" :key="p.pk" :p="p" />
        </div>
      </Dropdown>
    </v-item-group>
  </v-input>
</template>

<style scoped lang="sass">
.proposal-select
  opacity: .6
  transition: opacity 250ms
  .sheet
    transition: border-color 250ms
  &.isSelected
    opacity: 1
    .sheet
      border-color: rgb(var(--v-theme-success)) !important
  .selected-marker
    transition: background-color 250ms
</style>
