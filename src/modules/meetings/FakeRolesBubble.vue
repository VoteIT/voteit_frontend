<script setup lang="ts">
import BubbleHeader from './BubbleHeader.vue'
import { setFakeRoles } from './rules'

defineProps<{
  meetingId: number
}>()
// Open state, passed by Bubbles
defineModel<boolean>()
</script>

<template>
  <BubbleHeader
    icon="mdi-account-hard-hat"
    :title="$t('admin.testMode')"
    :subtitle="$t('admin.testModeActive')"
  />
  <v-btn
    block
    color="primary"
    class="mt-4"
    :text="$t('reset')"
    @click="setFakeRoles(meetingId)"
  />
</template>
