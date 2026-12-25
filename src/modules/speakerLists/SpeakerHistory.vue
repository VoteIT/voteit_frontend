<script lang="ts" setup>
import { imap, sum } from 'itertools'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { durationToString, naturalCompare } from '@/utils'
import { getApiLink } from '@/utils/restApi'
import User from '@/components/User.vue'
import useMeeting from '../meetings/useMeeting'
import useRoomStore from '../rooms/useRoomStore'

import useSpeakerAnnotations from './useSpeakerAnnotations'
import useSpeakerHistory from './useSpeakerHistory'
import useSpeakerSystems from './useSpeakerSystems'

const props = defineProps<{
  meetingId: number
}>()

function getDownloadUrl(system: number, type: 'csv' | 'json') {
  return getApiLink(`export-speakers/${system}/${type}/`)
}

const { t } = useI18n()
const { isModerator } = useMeeting(() => props.meetingId)
const { getRoom } = useRoomStore()
const { allSpeakerSystems } = useSpeakerSystems(() => props.meetingId)
const currentTab = ref('default')
const speakerSystem = computed(() => {
  if (allSpeakerSystems.value.length === 1) return allSpeakerSystems.value[0].pk
  return Number(currentTab.value) || undefined
})
const { failed, history } = useSpeakerHistory(
  () => props.meetingId,
  speakerSystem
)
const { annotateSpeaker } = useSpeakerAnnotations(() => props.meetingId, t)

function secondsToTimeDisplay(seconds: number) {
  return durationToString(seconds * 1000)
}

function getSystemTabs() {
  const compare = naturalCompare()
  return allSpeakerSystems.value
    .map((system) => ({
      value: String(system.pk),
      text: getRoom(system.room)?.title ?? '-'
    }))
    .sort((a, b) => compare(a.text, b.text))
}

const systemTabs = computed(() => {
  if (allSpeakerSystems.value.length <= 1) return
  return [
    {
      value: 'default',
      text: t('all')
    },
    ...getSystemTabs()
  ]
})

const totalTime = computed(
  () =>
    history.value &&
    secondsToTimeDisplay(sum(history.value.map((e) => e.seconds_spoken)))
)
const totalTimes = computed(() =>
  history.value ? sum(imap(history.value, (e) => e.times_spoken)) : 0
)
const annotatedHistory = computed(
  () =>
    history.value &&
    history.value.map((e) => ({
      ...annotateSpeaker(e),
      timeSpoken: secondsToTimeDisplay(e.seconds_spoken)
    }))
)
</script>

<template>
  <div class="mt-4">
    <div class="d-flex">
      <v-tabs :items="systemTabs" v-model="currentTab" />
      <v-spacer />
      <v-menu v-if="speakerSystem && isModerator">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            color="primary"
            :disabled="!annotatedHistory?.length"
            prepend-icon="mdi-download"
            :text="$t('download')"
            variant="tonal"
          />
        </template>
        <v-list>
          <v-list-item
            :href="getDownloadUrl(speakerSystem, 'csv')"
            append-icon="mdi-file-download"
            :title="`${t('speaker.history')} (CSV)`"
          />
          <v-list-item
            :href="getDownloadUrl(speakerSystem, 'json')"
            append-icon="mdi-file-download"
            :title="`${t('speaker.history')} (JSON)`"
          />
        </v-list>
      </v-menu>
    </div>
    <v-table v-if="annotatedHistory">
      <thead>
        <tr>
          <th>
            {{ $t('name') }}
          </th>
          <th>
            {{ $t('speaker.timesSpoken', totalTimes) }}
          </th>
          <th>
            {{ $t('speaker.timeSpoken', { time: totalTime }) }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{
            annotations,
            user,
            times_spoken,
            timeSpoken
          } in annotatedHistory"
          :key="user"
        >
          <td>
            <User :pk="user" userid />
            <div
              v-for="({ icon, text }, i) in annotations"
              :key="i"
              class="text-caption text-secondary"
            >
              <v-icon :icon="icon" size="small" />
              {{ text }}
            </div>
          </td>
          <td>
            {{ times_spoken }}
          </td>
          <td>
            {{ timeSpoken }}
          </td>
        </tr>
      </tbody>
    </v-table>
    <v-alert
      v-else-if="failed"
      class="mt-4"
      :text="$t('speaker.historyFetchFailed')"
      type="error"
    />
    <div v-else class="text-center">
      <v-progress-circular indeterminate />
    </div>
  </div>
</template>
