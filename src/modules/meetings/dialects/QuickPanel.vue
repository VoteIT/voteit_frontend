<script lang="ts" setup>
import useMeeting from '../useMeeting'

const props = defineProps<{ meetingId: number }>()
const { meeting } = useMeeting(() => props.meetingId)
</script>

<template>
  <v-card-text v-if="meeting?.dialect">
    <strong>{{ meeting.dialect.title }}:</strong>
    {{ meeting.dialect.description }}
  </v-card-text>
  <v-card-text v-else>
    <em>{{ $t('meeting.noDialectDescription') }}</em>
  </v-card-text>
</template>
