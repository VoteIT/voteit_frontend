<script lang="ts" setup>
import ComponentQuickPanel from '../meetings/ComponentQuickPanel.vue'

defineProps<{ meetingId: number }>()
</script>

<template>
  <ComponentQuickPanel
    :meeting-id="meetingId"
    component-name="proposal_print"
    :switch-label="$t('printing.enable')"
  />
</template>
