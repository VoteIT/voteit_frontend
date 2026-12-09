<script setup lang="ts">
import type { ValidationRule } from 'vuetify'

import type { Proposal } from '../proposals/types'
import ProposalSheet from '../proposals/ProposalSheet.vue'

defineProps<{
  errorMessages?: string | string[]
  /** Show only the selected proposals, and don't allow changes */
  locked?: boolean
  proposals: Proposal[]
  rules?: ValidationRule[]
}>()

const selected = defineModel<number[]>({ required: true })
</script>

<template>
  <v-input
    :error-messages="errorMessages"
    hide-details="auto"
    :model-value="selected"
    :rules="rules"
  >
    <v-item-group
      class="d-flex flex-column ga-3 flex-grow-1"
      multiple
      v-model="selected"
    >
      <v-item
        v-for="p in proposals"
        :key="p.pk"
        :value="p.pk"
        v-slot="{ isSelected, toggle }"
      >
        <v-expand-transition>
          <ProposalSheet
            v-show="!locked || isSelected"
            border
            class="proposal-select"
            :class="{
              isSelected,
              'cursor-pointer': !locked,
              'cursor-not-allowed': locked
            }"
            :proposal="p"
            @click="!locked && toggle?.()"
          >
            <template #actions>
              <v-fade-transition>
                <v-icon
                  v-if="isSelected"
                  :color="locked ? 'secondary' : 'success'"
                  icon="mdi-check-circle"
                  size="x-large"
                />
              </v-fade-transition>
            </template>
          </ProposalSheet>
        </v-expand-transition>
      </v-item>
    </v-item-group>
  </v-input>
</template>

<style scoped lang="sass">
.proposal-select
  opacity: .6
  transition: opacity 250ms, border-color 250ms
  &.isSelected
    opacity: 1
    border-color: rgb(var(--v-theme-success)) !important
</style>
