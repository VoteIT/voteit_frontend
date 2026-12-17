<script setup lang="ts">
import { computed, inject } from 'vue'

import { type Author, isGroupAuthor, isUserAuthor } from './types'
import useMeeting from './useMeeting'
import useMeetingId from './useMeetingId'
import useGroupStore from './useGroupStore'
import User from '@/components/User.vue'
import useUserDetails from '../organisations/useUserDetails'
import { useI18n } from 'vue-i18n'
import { getDisplayName } from '@/utils'
import { UserPopupKey } from '@/injectionKeys'

const { t } = useI18n()
const meetingId = useMeetingId()
const { isModerator } = useMeeting(meetingId)
const { getUser } = useUserDetails(meetingId)
const groupStore = useGroupStore()

const props = defineProps<{
  author: Author
  prependText?: string
  icon?: boolean
}>()

const noPopup = !inject(UserPopupKey, true)

const group = computed(() =>
  props.author.meeting_group
    ? groupStore.getMeetingGroup(props.author.meeting_group)
    : undefined
)

const groupName = computed(() => group.value?.title ?? '-')

/**
 * Only available for moderators and same group members.
 */
const groupUserId = computed(() => {
  if (!props.author.as_group) return
  if (
    !isModerator.value ||
    !groupStore.isGroupMember(props.author.meeting_group, props.author.author)
  )
    return
  const user = getUser(props.author.author)
  if (!user) return
  return t('postedBy', { name: getDisplayName(user) })
})
</script>

<template>
  <v-overlay
    v-if="isGroupAuthor(author)"
    scroll-strategy="close"
    location-strategy="connected"
    location="top center"
    origin="auto"
    :disabled="noPopup"
    :scrim="false"
    :transition="false"
  >
    <template #activator="{ props }">
      <span v-bind="props" :class="{ 'cursor-pointer': !noPopup }">
        <v-icon v-if="icon" size="small" class="mr-1" style="margin-top: -1px"
          >mdi-account-multiple</v-icon
        >
        {{ prependText }}
        {{ groupName }}
        <slot name="appendMain"></slot>
        <template v-if="$slots.appendSecondary">
          <br /><slot name="appendSecondary"></slot>
        </template>
      </span>
    </template>
    <v-card rounded="lg" class="mb-1" elevation="4">
      <v-card-item>
        <v-avatar
          color="secondary"
          icon="mdi-account-multiple"
          size="large"
          class="mt-1"
        />
        <v-card-title>
          {{ groupName }}
        </v-card-title>
        <v-card-subtitle v-if="groupUserId">
          {{ groupUserId }}
        </v-card-subtitle>
      </v-card-item>
    </v-card>
  </v-overlay>

  <span v-else-if="isUserAuthor(author)">
    {{ prependText }}
    <User :pk="author.author" />
    <slot name="appendMain"></slot>
    <template v-if="$slots.appendSecondary">
      <br /><slot name="appendSecondary"></slot>
    </template>
  </span>
  <span v-else>
    {{ prependText }}
    <User :pk="author.author" /> <slot name="appendMain"></slot>
    <template v-if="$slots.appendSecondary">
      <span class="ml-6"><slot name="appendSecondary"></slot></span>
    </template>
    <br />
    <small class="text-secondary">
      <v-icon icon="mdi-account-multiple" />
      {{ groupName }}
    </small>
  </span>
</template>
