<script setup lang="ts">
import PollList from '../polls/PollList.vue'

defineProps<{ agendaId: number }>()
</script>

<template>
  <v-row>
    <v-col offset-lg="2" lg="8">
      <PollList :agenda-item="agendaId" class="ga-4" :poll-gap="3">
        <template #empty>
          <p class="text-center text-medium-emphasis">
            <em>{{ $t('poll.noPublishedPolls') }}</em>
          </p>
        </template>
      </PollList>
    </v-col>
  </v-row>
</template>
