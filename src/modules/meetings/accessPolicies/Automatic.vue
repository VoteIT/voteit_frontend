<script lang="ts" setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { dialogAlert } from '@/utils'
import type { AccessPolicy } from '@/contentTypes/types'

import useMeeting from '../useMeeting'
import useMeetingId from '../useMeetingId'
import { automaticAccessType } from './contentTypes'
import { meetingType } from '../contentTypes'

const props = defineProps<{ policy: AccessPolicy }>()

const router = useRouter()
const meetingId = useMeetingId()
const { meetingRoute } = useMeeting(meetingId)
const submitting = ref(false)

async function joinNow() {
  submitting.value = true
  try {
    await automaticAccessType.api.action('join', props.policy.pk)
    router.push(meetingRoute.value)
  } catch {
    dialogAlert("Couldn't join meeting")
  }
  submitting.value = false
}
</script>

<template>
  <v-alert icon="mdi-door-open" :title="$t('accessPolicies.automatic.title')">
    <p class="mb-2">{{ $t('accessPolicies.automatic.joinDescription') }}</p>
    <div class="mb-4 d-flex flex-wrap ga-1">
      <v-chip v-for="role in policy.roles_given" :key="role">
        {{ meetingType.getRole(role).translateName($t) }}
      </v-chip>
    </div>
    <div class="d-sm-none text-right">
      <v-btn
        color="primary"
        :disabled="submitting"
        :loading="submitting"
        :text="$t('join.now')"
        @click="joinNow"
      />
    </div>
    <template #append>
      <v-btn
        class="d-none d-sm-flex"
        color="primary"
        :disabled="submitting"
        :loading="submitting"
        :text="$t('join.now')"
        @click="joinNow"
      />
    </template>
  </v-alert>
</template>
