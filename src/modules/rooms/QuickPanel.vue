<script setup lang="ts">
import { sorted } from 'itertools'
import { computed, toRef } from 'vue'

import useAgenda from '../agendas/useAgenda'
import useRooms from './useRooms'

const props = defineProps<{ meetingId: number }>()
const meetingId = toRef(props, 'meetingId')
const { agenda } = useAgenda(meetingId)
const { meetingRooms } = useRooms(meetingId)

const sortedRooms = computed(() => {
  const aid = agenda.value.at(0)?.pk
  return sorted(
    meetingRooms.value.map(({ open, pk, title }) => ({
      open,
      pk,
      title,
      to: aid
        ? {
            name: 'room:broadcast',
            params: {
              id: meetingId.value,
              roomId: pk,
              aid
            }
          }
        : undefined
    })),
    (r) => r.title.toLocaleLowerCase()
  )
})
</script>

<template>
  <v-card-actions v-if="sortedRooms.length" class="overflow-x-auto">
    <v-btn
      v-for="{ pk, open, title, to } in sortedRooms"
      :key="pk"
      color="primary"
      :disabled="!to"
      :prepend-icon="open ? 'mdi-broadcast' : 'mdi-broadcast-off'"
      size="small"
      :to="to"
      :text="title"
      :variant="open ? 'flat' : 'tonal'"
      @click.stop
    />
  </v-card-actions>
  <v-card-text v-else>
    <em>{{ $t('room.notConfigured') }}</em>
  </v-card-text>
</template>
