<script lang="ts" setup>
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogAlert } from '@/utils'
import { NetworkError, parseRestError } from '@/utils/restApi'
import QueryDialog from '@/components/QueryDialog.vue'
import { meetingType } from '../contentTypes'
import useMeeting from '../useMeeting'

import useElectoralRegisters from './useElectoralRegisters'
import { iterErAttributes } from './utils'

const { t } = useI18n()
const props = defineProps<{ meetingId: number }>()
const meetingId = toRef(props, 'meetingId')
const { meeting } = useMeeting(meetingId)
const { availableErMethods, erMethodLocked } = useElectoralRegisters(meetingId)

const currentName = computed({
  get() {
    return meeting.value?.er_policy_name
  },
  async set(name) {
    if (name === meeting.value?.er_policy_name) return
    try {
      await meetingType.api.patch(meetingId.value, { er_policy_name: name })
    } catch (e) {
      if (e instanceof NetworkError)
        return dialogAlert('Could not reach server')
      const errors = parseRestError<{ er_policy_name: string }>(e)
      if (errors.er_policy_name)
        return dialogAlert(errors.er_policy_name.join('\n'))
      dialogAlert('Unknown error')
    }
  }
})

const methods = computed(() =>
  availableErMethods.value?.map((method) => {
    const isCurrent = method.name === currentName.value
    return {
      ...method,
      attributes: [...iterErAttributes(method, t)],
      isCurrent,
      props: {
        elevation: isCurrent ? 6 : 0,
        color: isCurrent ? 'info' : undefined,
        class: {
          'pa-4': isCurrent
        }
      }
    }
  })
)
</script>

<template>
  <div>
    <h2>{{ $t('electoralRegister.settings') }}</h2>
    <v-alert
      v-if="erMethodLocked"
      icon="mdi-cancel"
      :text="$t('electoralRegister.dialectChangeMethodDisallowed')"
      color="secondary"
      class="my-4"
    />
    <template v-for="method in methods" :key="method.name">
      <v-card
        v-if="method.isCurrent"
        :title="method.title"
        class="my-4"
        v-bind="method.props"
      >
        <v-card-text>
          {{ method.description }}
        </v-card-text>
        <v-card-actions v-if="method.attributes.length">
          <v-chip
            v-for="{ icon, text } in method.attributes"
            :key="text"
            :prepend-icon="icon"
            class="mr-1"
          >
            {{ text }}
          </v-chip>
        </v-card-actions>
      </v-card>
      <QueryDialog v-else :confirm="() => (currentName = method.name)">
        <template #activator="activator">
          <v-card
            :title="method.title"
            class="my-4"
            v-bind="{ ...method.props, ...activator.props }"
          >
            <v-card-text>
              {{ method.description }}
            </v-card-text>
            <v-card-actions v-if="method.attributes.length">
              <v-chip
                v-for="{ icon, text } in method.attributes"
                :key="text"
                :prepend-icon="icon"
                class="mr-1"
              >
                {{ text }}
              </v-chip>
            </v-card-actions>
          </v-card>
        </template>
        <i18n-t keypath="electoralRegister.confirmMethodChange">
          <template #name>
            <strong>
              {{ method.title }}
            </strong>
          </template>
        </i18n-t>
      </QueryDialog>
    </template>
  </div>
</template>
