<script setup lang="ts">
import { shallowRef } from 'vue'

import PollList from '../polls/PollList.vue'
import { PollState } from '../polls/types'

defineProps<{ agendaId: number }>()

const MAIN_STATES = [
  PollState.Ongoing,
  PollState.Closed,
  PollState.Finished,
  PollState.Withheld
]
const OTHER_STATES = Object.values(PollState).filter(
  (state) => !MAIN_STATES.includes(state)
)

// Shared, so that a poll moved out of the main column opens its new group
const openStates = shallowRef<PollState[]>([])
</script>

<template>
  <v-row>
    <v-col cols="12" lg="8">
      <PollList
        v-model="openStates"
        :agenda-item="agendaId"
        always-open
        class="ga-6"
        :poll-gap="3"
        :states="MAIN_STATES"
      >
        <template #empty>
          <p class="text-center text-medium-emphasis">
            <em>{{ $t('agenda.noOpenOrClosedPolls') }}</em>
          </p>
        </template>
      </PollList>
    </v-col>
    <v-col cols="12" lg="4">
      <PollList
        v-model="openStates"
        :agenda-item="agendaId"
        class="ga-1"
        :states="OTHER_STATES"
      />
    </v-col>
  </v-row>
</template>
