<script lang="ts" setup>
import ComponentQuickPanel from '../meetings/ComponentQuickPanel.vue'

defineProps<{ meetingId: number }>()

// TODO: Confirm dialog when deactivating, warning of consequences if used...
</script>

<template>
  <ComponentQuickPanel
    :meeting-id="meetingId"
    component-name="notes"
    :switch-label="$t('notes.enable')"
  >
    {{ $t('notes.description') }}
  </ComponentQuickPanel>
</template>
