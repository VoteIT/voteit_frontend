<script lang="ts" setup>
import { computed, toRef } from 'vue'
import { useClipboard } from '@vueuse/core'

import { AccessPolicyType } from '@/contentTypes/types'

import useMeeting from '../useMeeting'

import useAccessPolicies from './useAccessPolicies'

const { copy, copied } = useClipboard()
const props = defineProps<{ meetingId: number }>()
const meetingId = toRef(props, 'meetingId')
const { meetingJoinUrl } = useMeeting(meetingId)
const { accessPolicies } = useAccessPolicies(meetingId)

const hasAutomatic = computed(() =>
  accessPolicies.value.some(
    (ap) => ap.active && ap.name === AccessPolicyType.Automatic
  )
)
</script>

<template>
  <template v-if="hasAutomatic">
    <v-card-text>
      {{ $t('accessPolicies.automatic.isActive') }}
    </v-card-text>
    <v-card-actions>
      <v-tooltip
        :model-value="copied"
        :text="$t('copied')"
        :open-on-hover="false"
      >
        <template #activator="{ props }">
          <v-btn
            :color="copied ? 'success' : 'primary'"
            prepend-icon="mdi-content-copy"
            :text="$t('meeting.copyUrl')"
            variant="elevated"
            v-bind="props"
            @click.prevent="copy(meetingJoinUrl)"
          />
        </template>
      </v-tooltip>
    </v-card-actions>
  </template>
  <v-card-text v-else>
    {{ $t('accessPolicy.settings') }}
  </v-card-text>
</template>
