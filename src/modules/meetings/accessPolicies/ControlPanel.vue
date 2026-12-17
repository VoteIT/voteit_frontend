<script lang="ts" setup>
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'

import QueryDialog from '@/components/QueryDialog.vue'
import useErrorHandler from '@/composables/useErrorHandler'
import { AccessPolicyType } from '@/contentTypes/types'

import useMeeting from '../useMeeting'
import { MeetingRole } from '../types'
import { translateMeetingRole } from '../utils'

import { meetingType } from '../contentTypes'
import useAccessPolicies from './useAccessPolicies'

const NON_MODIFIABLE_ROLES = Object.freeze([
  MeetingRole.Participant,
  MeetingRole.Moderator
])

const { t } = useI18n()
const props = defineProps<{ meetingId: number }>()
const meetingId = toRef(props, 'meetingId')
const { meeting, meetingDialect, meetingJoinUrl } = useMeeting(meetingId)
const { handled } = useErrorHandler({ target: 'dialog' })
const {
  accessPolicies,
  hasActivePolicy,
  addPolicy,
  deletePolicy,
  setActive,
  setRoles
} = useAccessPolicies(meetingId)

function translateAP(ap: AccessPolicyType): {
  description: string
  title: string
} {
  switch (ap) {
    case AccessPolicyType.Automatic:
      return {
        description: t('accessPolicies.automatic.description'),
        title: t('accessPolicies.automatic.title')
      }
    case AccessPolicyType.ModeratorApproved:
      // Not implemented
      return {
        description: 'accessPolicies.moderatorApproved.description',
        title: 'accessPolicies.moderatorApproved.title'
      }
  }
}

const annotatedPolicies = computed(() => {
  return accessPolicies.value.map((ap) => ({
    ...ap,
    ...translateAP(ap.name)
  }))
})

async function addAutomaticAccess() {
  await addPolicy({
    meeting: meetingId.value,
    name: AccessPolicyType.Automatic,
    roles_given: [MeetingRole.Participant]
  })
}

const meetingListed = computed<boolean>({
  get() {
    return !!meeting.value && meeting.value.visible_in_lists
  },
  // Must await: a bare call left the rejection unobservable, so a failed
  // toggle was silent.
  async set(value) {
    await handled(
      () =>
        meetingType.api.patch(meetingId.value, {
          visible_in_lists: value
        }),
      'visible_in_lists'
    )
  }
})

const roles = computed(() => {
  return Object.values(MeetingRole)
    .filter((r) => !meetingDialect.value?.block_roles?.includes(r))
    .map((value) => ({
      disabled: NON_MODIFIABLE_ROLES.includes(value),
      text: translateMeetingRole(value, t),
      value
    }))
})

const { copy, copied } = useClipboard()
</script>

<template>
  <div>
    <h2 class="mb-2">
      {{ $t('accessPolicy.settings') }}
    </h2>
    <v-row>
      <v-col>
        <v-alert type="info" title="Bjud in deltagare">
          <p class="mb-2">
            {{ $t('accessPolicy.invitationsAlert') }}
          </p>
          <v-btn
            color="primary"
            prepend-icon="mdi-account"
            :text="$t('meeting.participants')"
            :to="{ name: 'participants' }"
          />
        </v-alert>
        <v-switch
          :label="$t('meeting.visibleInLists')"
          v-model="meetingListed"
          color="primary"
          :messages="$t('accessPolicy.listedMeetingHelp')"
        />
        <v-expand-transition>
          <div v-if="meetingListed && !hasActivePolicy">
            <v-alert
              type="warning"
              :title="$t('accessPolicy.noAccessPolicies')"
              :text="$t('accessPolicy.noAccessPoliciesAlert')"
              class="my-4"
            />
          </div>
        </v-expand-transition>
        <div class="my-12 text-center">
          <v-btn
            v-if="!accessPolicies.length"
            color="primary"
            prepend-icon="mdi-account-cog"
            size="large"
            :text="$t('accessPolicies.automatic.add')"
            @click="addAutomaticAccess"
          />
        </div>
        <v-card v-for="p in annotatedPolicies" :key="p.pk">
          <div class="d-flex align-start pr-3">
            <v-card-title class="flex-grow-1">
              {{ p.title }}
            </v-card-title>
            <v-switch
              color="primary"
              :modelValue="p.active"
              @update:modelValue="setActive(p, $event!)"
              :label="$t('active')"
              class="flex-grow-0"
              hide-details
            />
          </div>
          <v-card-text>
            <p class="mb-4">
              {{ p.description }}
            </p>
            <h2 class="text-h6 mb-2">
              {{ $t('selectRoles') }}
            </h2>
            <div>
              <v-chip-group
                :modelValue="p.roles_given"
                @update:modelValue="setRoles(p, $event)"
                multiple
              >
                <v-chip
                  color="primary"
                  v-for="role in roles"
                  :key="role.value"
                  v-bind="role"
                />
              </v-chip-group>
            </div>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-tooltip
              v-if="p.active"
              :model-value="copied"
              :text="$t('copied')"
              location="top"
              :open-on-hover="false"
            >
              <template #activator="{ props }">
                <v-btn
                  :color="copied ? 'success' : 'primary'"
                  prepend-icon="mdi-content-copy"
                  :text="$t('meeting.copyUrl')"
                  variant="elevated"
                  v-bind="props"
                  @click="copy(meetingJoinUrl)"
                />
              </template>
            </v-tooltip>
            <QueryDialog
              :text="$t('accessPolicy.confirmDelete')"
              color="warning"
              :confirm="() => deletePolicy(p)"
            >
              <template #activator="{ props }">
                <v-btn
                  color="warning"
                  prepend-icon="mdi-delete"
                  :text="$t('content.delete')"
                  v-bind="props"
                />
              </template>
            </QueryDialog>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </div>
</template>
