<script lang="ts" setup>
import { filter } from 'itertools'
import { computed } from 'vue'

import { meetingSlotPlugins } from './registry'
import useMeeting from './useMeeting'
import useMeetingId from './useMeetingId'

const meetingId = useMeetingId()
const { meeting } = useMeeting(meetingId)

const props = defineProps<{ name: string }>()

const components = computed(() => {
  return filter(
    meeting.value ? meetingSlotPlugins.getActivePlugins(meeting.value) : [],
    (plugin) => plugin.slot === props.name
  )
})
</script>

<template>
  <component
    v-for="{ component, id } in components"
    :key="id"
    :is="component"
  />
  <slot v-if="!components.length"></slot>
</template>
