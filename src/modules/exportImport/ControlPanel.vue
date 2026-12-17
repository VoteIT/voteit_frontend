<script lang="ts" setup>
import { computed } from 'vue'

import useMeetingStore from '../meetings/useMeetingStore'
import { MeetingState } from '../meetings/types'

import ImportSection from './ImportSection.vue'
import ExportSection from './ExportSection.vue'
import DownloadSection from './DownloadSection.vue'

const props = defineProps<{ meetingId: number }>()
const meetingStore = useMeetingStore()

const isUpcoming = computed(
  () =>
    meetingStore.getMeeting(props.meetingId)?.state === MeetingState.Upcoming
)
</script>

<template>
  <div>
    <h1 class="mb-6">{{ $t('exportImport.importAndExport') }}</h1>
    <ImportSection v-if="isUpcoming" class="mb-8" :meeting-id="meetingId" />
    <v-alert
      v-else
      class="mb-8"
      type="info"
      variant="tonal"
      :text="$t('exportImport.importOnlyUpcoming')"
    />
    <v-divider class="my-6" />
    <ExportSection :meeting-id="meetingId" />
    <v-divider class="my-6" />
    <DownloadSection :meeting-id="meetingId" />
  </div>
</template>
