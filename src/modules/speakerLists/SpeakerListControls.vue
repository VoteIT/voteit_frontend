<script setup lang="ts">
import { map, range } from 'itertools'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { onKeyStroke } from '@vueuse/core'

import { navigationEventAllowed } from '@/utils/keyNavigation'
import UserAvatar from '@/components/UserAvatar.vue'
import User from '@/components/User.vue'
import Moment from '@/components/Moment.vue'
import UserSearch from '@/components/UserSearch.vue'
import useErrorHandler from '@/composables/useErrorHandler'

import useAuthStore from '../auth/useAuthStore'
import { meetingType } from '../meetings/contentTypes'
import { IUser } from '../organisations/types'

import { speakerSystemType } from './contentTypes'
import useSpeakerList from './useSpeakerList'
import * as speakerRules from './rules'
import SpeakerEntry from './SpeakerEntry.vue'
import useSpeakerGroups from './useSpeakerGroups'
import useSpeakerStore from './useSpeakerStore'

const props = defineProps<{
  keyBindings: 'all' | 'startStop'
  listId: number
  meetingId: number
}>()

const { t } = useI18n()
const authStore = useAuthStore()
const { speakerApi } = useSpeakerStore()

const {
  canStartSpeaker,
  speakerSystem,
  speakerQueue,
  userQueue,
  startSpeaker,
  stopSpeaker,
  undoSpeaker
} = useSpeakerList(() => props.listId)
const { currentSpeaker, speakerGroups } = useSpeakerGroups(
  () => props.meetingId,
  () => props.listId,
  t
)
const { handler } = useErrorHandler({ target: 'dialog' })

/**
 * Speaker actions, with errors reported to the user.
 */
const handle = {
  start: handler(startSpeaker),
  stop: handler(stopSpeaker),
  undo: handler(undoSpeaker),
  add: handler((user: number) => speakerApi.add(props.listId, user)),
  remove: handler(speakerApi.delete)
}

const canManageSystem = computed(() =>
  speakerRules.canManageSystem(speakerSystem.value)
)
// Unlike starting, this is possible in an inactive system or closed meeting too
const canStopSpeaker = computed(
  () => canManageSystem.value && !!currentSpeaker.value
)

/**
 * Users that are already speaking or in queue can't be added to queue
 */
function checkUserInQueue(user: number) {
  return !!userQueue.value?.includes(user)
}

// For user search
const userSearchParams = computed(() => ({ meeting: props.meetingId }))
/**
 * Users whose roles we have fetched, per "<contentType>/<pk>". Once fetched,
 * live role changes keep them up to date, and the store can't tell us this:
 * a user without roles has no entry at all.
 */
const fetchedRoleUsers = new Map<string, Set<number>>()
async function fetchMissingRoles(
  key: string,
  users: number[],
  fetch: (users: number[]) => Promise<void>
) {
  let fetched = fetchedRoleUsers.get(key)
  if (!fetched) {
    // Our own roles always come with the channels
    fetched = new Set(authStore.user ? [authStore.user.pk] : [])
    fetchedRoleUsers.set(key, fetched)
  }
  const missing = users.filter((user) => !fetched.has(user))
  if (!missing.length) return
  await fetch(missing)
  for (const user of missing) fetched.add(user)
}
/**
 * We only get our own roles from the channels, so fetch the roles that decide
 * whether the found users may speak.
 */
async function fetchSpeakerRoles(users: IUser[], signal: AbortSignal) {
  const system = speakerSystem.value
  if (!system) return
  const pks = users.map((user) => user.pk)
  await Promise.all([
    fetchMissingRoles(`speaker_system/${system.pk}`, pks, (missing) =>
      speakerSystemType.fetchRoles(system.pk, missing, signal)
    ),
    system.meeting_roles_to_speaker.length &&
      fetchMissingRoles(`meeting/${system.meeting}`, pks, (missing) =>
        meetingType.fetchRoles(system.meeting, missing, signal)
      )
  ])
}
/**
 * Users that can't be added are shown disabled, with the reason why
 */
function userDisabledReason({ pk }: IUser): string | undefined {
  if (currentSpeaker.value?.user === pk) return t('speaker.userIsSpeaking')
  if (checkUserInQueue(pk)) return t('speaker.userInQueue')
  if (
    !speakerSystem.value ||
    !speakerRules.isSystemSpeaker(speakerSystem.value, pk)
  )
    return t('speaker.userNotSpeaker')
}

function isSelf(userId: number) {
  return authStore.user?.pk === userId
}

/*
 * Keyboard navigation
 */
if (props.keyBindings === 'all')
  onKeyStroke(
    (e) =>
      map(range(1, 10), String).includes(e.key) && navigationEventAllowed(e),
    (e) => {
      const speaker = speakerQueue.value[Number(e.key) - 1]
      if (!canStartSpeaker.value || !speaker) return
      handle.start(speaker.pk)
    }
  )
onKeyStroke(
  (e) => e.key === 'z' && navigationEventAllowed(e, ['ctrlKey']),
  (e) => e.ctrlKey && canStopSpeaker.value && handle.undo()
)
onKeyStroke(
  (e) => e.key === 's' && navigationEventAllowed(e),
  () => canStartSpeaker.value && speakerQueue.value.length && handle.start()
)
onKeyStroke(
  (e) => e.key === 'e' && navigationEventAllowed(e),
  () => canStopSpeaker.value && handle.stop()
)
/*
 * End keyboard navigation
 */
</script>

<template>
  <div>
    <div class="btn-group mb-2">
      <v-btn
        color="primary"
        :disabled="!canStartSpeaker || !speakerQueue.length"
        @click="handle.start()"
        ><v-icon icon="mdi-play"
      /></v-btn>
      <v-btn color="primary" :disabled="!canStopSpeaker" @click="handle.stop"
        ><v-icon icon="mdi-stop"
      /></v-btn>
      <v-btn color="primary" :disabled="!canStopSpeaker" @click="handle.undo"
        ><v-icon icon="mdi-undo"
      /></v-btn>
    </div>
    <!-- Adding speakers has the same requirements as starting them -->
    <div class="d-flex no-keynav" v-if="canStartSpeaker">
      <UserSearch
        :label="$t('speaker.addByName')"
        :disabled-reason="userDisabledReason"
        :prepare="fetchSpeakerRoles"
        @submit="handle.add($event)"
        :params="userSearchParams"
        instant
        class="flex-grow-1"
      />
    </div>
    <p v-else-if="!canManageSystem">
      <em>{{ $t('speaker.cantManageList') }}</em>
    </p>
    <v-card elevation="4" rounded="lg" v-if="currentSpeaker" class="my-4">
      <template #prepend>
        <UserAvatar :pk="currentSpeaker.user" />
      </template>
      <template #title>
        <User :pk="currentSpeaker.user" />
      </template>
      <template v-if="currentSpeaker.annotations.length" #subtitle>
        <div
          v-for="({ icon, text }, i) in currentSpeaker.annotations"
          :key="i"
          class="text-wrap"
        >
          <v-icon :icon="icon" size="small" />
          {{ text }}
        </div>
      </template>
      <div class="text-h3 text-right pa-3 pt-0">
        <Moment in-seconds ordinary :date="currentSpeaker.started" />
      </div>
    </v-card>
    <v-list
      v-if="speakerGroups.length"
      density="comfortable"
      bg-color="background"
    >
      <template v-for="{ title, queue } in speakerGroups" :key="title">
        <v-list-subheader v-if="title" class="mt-3">
          {{ title }}
        </v-list-subheader>
        <SpeakerEntry
          v-for="speaker in queue"
          :key="speaker.pk"
          :annotations="speaker.annotations"
          :user="speaker.user"
          :class="{ self: isSelf(speaker.user) }"
        >
          <template #append>
            <span class="btn-group d-flex flex-nowrap">
              <v-btn
                color="primary"
                :disabled="!canStartSpeaker"
                @click="handle.start(speaker.pk)"
                size="x-small"
              >
                <v-icon icon="mdi-play" />
              </v-btn>
              <v-btn
                color="warning"
                :disabled="!canManageSystem"
                @click="handle.remove(speaker.pk)"
                size="x-small"
              >
                <v-icon icon="mdi-delete" />
              </v-btn>
            </span>
          </template>
        </SpeakerEntry>
      </template>
    </v-list>
    <p v-else class="mt-4">
      <em>{{ $t('speaker.queueEmpty') }}</em>
    </p>
  </div>
</template>
