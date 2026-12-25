<script setup lang="ts">
import { computed } from 'vue'

import useAgenda from '../agendas/useAgenda'
import useRooms from './useRooms'

const props = defineProps<{ meetingId: number }>()
const { agenda } = useAgenda(() => props.meetingId)
const { meetingRooms } = useRooms(() => props.meetingId)

const rooms = computed(() => {
  const aid = agenda.value.at(0)?.pk
  return meetingRooms.value.map(({ open, pk, title }) => ({
    open,
    pk,
    title,
    to: aid
      ? {
          name: 'room:broadcast',
          params: {
            id: props.meetingId,
            roomId: pk,
            aid
          }
        }
      : undefined
  }))
})
</script>

<template>
  <v-card-actions v-if="rooms.length" class="overflow-x-auto">
    <v-btn
      v-for="{ pk, open, title, to } in rooms"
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
