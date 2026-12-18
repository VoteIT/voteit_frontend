<script lang="ts" setup>
import { computed, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'

import { openDialogEvent } from '@/utils/events'
import UserMenu from '@/components/UserMenu.vue'
import AppBar from '@/components/AppBar.vue'
import usePermission, {
  PermissionDeniedStrategy
} from '@/composables/usePermission'
import useAuthStore from '../auth/useAuthStore'

import Bubbles from './Bubbles.vue'
import ComponentSlot from './ComponentSlot.vue'
import FakeRolesDialog from './FakeRolesDialog.vue'
import NavigationDrawer from './NavigationDrawer.vue'
import useMeeting from './useMeeting'
import useMeetingGroups from './useMeetingGroups'
import { MeetingRole } from './types'
import { DEFAULT_ROLE_ORDER } from './constants'
import { getMeetingRoleIcon } from './utils'
import { meetingType } from './contentTypes'
import { meetingDialectChangedEvent } from './events'
import { meetingFetchFailed } from './requirements'

const props = defineProps<{
  meetingId: number
}>()

const { t } = useI18n()
const authStore = useAuthStore()
const { canViewMeeting, meeting, userRoles } = useMeeting(() => props.meetingId)

const { groupRoles, userGroups } = useMeetingGroups(() => props.meetingId)

function nonParticipantRole(role: MeetingRole) {
  return role !== MeetingRole.Participant
}

const roleList = computed(() => {
  return DEFAULT_ROLE_ORDER.filter(
    (role) => nonParticipantRole(role) && userRoles.value?.has(role)
  ).map((role) => ({
    prependIcon: getMeetingRoleIcon(role),
    title: meetingType.getRole(role).translateName(t)
  }))
})

const groupList = computed(() => {
  return userGroups.value.map(({ title, memberships }) => {
    const groupRole = memberships.find(
      (membership) => membership.user === authStore.user?.pk
    )?.role
    return {
      prependIcon: 'mdi-account-group',
      subtitle: groupRoles.value.find(({ pk }) => pk === groupRole)?.title,
      title
    }
  })
})

// The meeting and its channel are in before this view is mounted - see
// meetingRequirement. This is the backstop for what the guard can't decide:
// roles revoked while the user is here, and a fetch that never got through.
const viewPermission = computed(
  () => !meetingFetchFailed.value && canViewMeeting.value
)

usePermission(viewPermission, {}, PermissionDeniedStrategy.RequireLogin)

function promptDialectReload() {
  openDialogEvent.emit({
    resolve(reload) {
      if (reload) location.reload()
      else setTimeout(promptDialectReload, 30_000) // re-ask after 30 s to give users time to finish their action
    },
    title: t('meeting.dialectReloadQuery'),
    dismissible: false,
    no: t('system.reloadLater'),
    yes: t('system.reloadNow')
  })
}

const dialectChanged = meetingDialectChangedEvent.on((pk) => {
  if (pk === props.meetingId) promptDialectReload()
})
onBeforeUnmount(dialectChanged.dispose)
</script>

<template>
  <AppBar hasNavDrawer :title="meeting?.title" />
  <UserMenu>
    <template #prependProfile v-if="roleList.length || userGroups.length">
      <template v-if="roleList.length">
        <v-list-subheader>
          {{ $t('meeting.yourRoles') }}
        </v-list-subheader>
        <v-list-item
          v-for="props in roleList"
          :key="props.title"
          v-bind="props"
          density="compact"
        />
        <FakeRolesDialog />
      </template>
      <template v-if="userGroups.length">
        <v-list-subheader>
          {{ $t('meeting.yourGroups') }}
        </v-list-subheader>
        <v-list-item
          v-for="props in groupList"
          :key="props.title"
          v-bind="props"
          density="compact"
        />
      </template>
      <ComponentSlot name="appendUserMenu" />
    </template>
  </UserMenu>
  <NavigationDrawer />
  <v-main>
    <div id="toolbar"></div>
    <v-container>
      <router-view />
      <Bubbles />
    </v-container>
  </v-main>
</template>
