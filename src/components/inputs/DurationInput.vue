<script setup lang="ts">
import { reactive, watch } from 'vue'

defineProps<{ errorMessages?: string | string[] }>()
const model = defineModel<number>({ default: 0 })

const duration = reactive({
  minutes: Math.floor(model.value / 60),
  seconds: model.value % 60
})

watch(duration, ({ minutes, seconds }) => {
  // An emptied field holds '', which would turn the sum into a string
  model.value = minutes * 60 + (seconds || 0)
})
</script>

<template>
  <v-input :error-messages="errorMessages">
    <div class="d-flex flex-grow-1">
      <v-text-field
        type="number"
        min="0"
        :error="!!errorMessages?.length"
        hide-details
        :label="$t('input.minutes')"
        v-model.number="duration.minutes"
      />
      <div class="mr-1"></div>
      <v-text-field
        type="number"
        min="0"
        max="59"
        :error="!!errorMessages?.length"
        hide-details
        :label="$t('input.seconds')"
        v-model.number="duration.seconds"
      />
    </div>
  </v-input>
</template>
