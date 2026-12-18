<script lang="ts" setup>
import { computed } from 'vue'

import { IFlagButton } from './types'

defineOptions({ inheritAttrs: false })

defineProps<{
  button: IFlagButton
  readonly?: boolean
  working?: boolean
}>()

defineEmits(['listOpen'])

const model = defineModel<boolean>()

const variant = computed(() => {
  return model.value ? 'flat' : 'tonal'
})
</script>

<template>
  <span v-tooltip:top="button.description">
    <v-btn
      v-if="model || !readonly"
      v-bind="$attrs"
      :color="button.color"
      :loading="working"
      :prepend-icon="button.icon"
      :readonly="readonly"
      size="small"
      :text="button.title"
      :variant="variant"
      @click.prevent="!readonly && (model = !model)"
    />
  </span>
</template>
