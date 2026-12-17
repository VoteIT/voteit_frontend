<script lang="ts" setup>
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { dialogAlert, dialogQuery, getFullName } from '@/utils'
import { ThemeColor } from '@/utils/types'
import { getApiLink } from '@/utils/restApi'
import UserSearch from '@/components/UserSearch.vue'
import RoleMatrix from '@/components/RoleMatrix.vue'
import useErrorHandler from '@/composables/useErrorHandler'

import useAuthStore from '../auth/useAuthStore'
import InvitationsTab from '../meetingInvites/InvitationsTab.vue'
import { IUser } from '../organisations/types'
import useUserDetails from '../organisations/useUserDetails'
import useOrgStore from '../organisations/useOrgStore'
import SpeakerHistory from '../speakerLists/SpeakerHistory.vue'
import useSpeakerSystems from '../speakerLists/useSpeakerSystems'

import { DEFAULT_ROLE_ORDER } from './constants'
import useMeeting from './useMeeting'
import { MeetingRole } from './types'
import { meetingType } from './contentTypes'
import useMeetingTitle from './useMeetingTitle'
import MeetingGroupsTab from './MeetingGroupsTab.vue'
import MeetingToolbar from './MeetingToolbar.vue'
import { roleIcons } from './utils'
import useMeetingGroups from './useMeetingGroups'
import useGroupStore from './useGroupStore'

const props = defineProps<{
  meetingId: number
  tabId?: string
}>()

const { t } = useI18n()
const router = useRouter()
const { handler } = useErrorHandler({ target: 'dialog' })
const authStore = useAuthStore()
const { meetingDialect, canChangeRoles, canViewMeetingInvite } =
  useMeeting(() => props.meetingId)
const { getUserIds } = meetingType.useContextRoles()
const { getUser } = useUserDetails(() => props.meetingId)
const { hasSpeakerSystems } = useSpeakerSystems(() => props.meetingId)
const orgStore = useOrgStore()

useMeetingTitle(() => props.meetingId, t('meeting.participants'))

function getDownloadUrl(type: 'csv' | 'json') {
  return getApiLink(`export-participants/${props.meetingId}/${type}/`)
}

const matrixCols = DEFAULT_ROLE_ORDER.slice(1)

const addRole = handler(
  (user: number, role: string) =>
    meetingType.addRoles(props.meetingId, user, role),
  'roles'
)

function addUser(user: number) {
  addRole(user, MeetingRole.Participant)
}

const readonlyRoles = computed(() => {
  if (!meetingDialect.value?.block_roles) return
  return Object.fromEntries(
    meetingDialect.value.block_roles.map((role) => [
      role,
      t('meeting.dialectReadonlyRole')
    ])
  )
})

/**
 * Without a role, the user is about to be removed from the meeting
 */
async function removeConfirm(userPk: number, role?: MeetingRole) {
  if (userPk === authStore.user?.pk) {
    if (!role) {
      dialogAlert(t('meeting.cantRemoveSelf'), ThemeColor.Warning)
      return false
    }
    if (role === MeetingRole.Moderator) {
      dialogAlert(t('meeting.cantRemoveSelfModerator'), ThemeColor.Warning)
      return false
    }
  }
  if (!role)
    return dialogQuery({
      title: t('meeting.confirmRemoveParticipant'),
      theme: ThemeColor.Warning
    })
  return true
}

const participantIds = computed(() => new Set(getUserIds(props.meetingId)))
function userDisabledReason({ pk }: IUser): string | undefined {
  if (participantIds.value.has(pk)) return t('meeting.alreadyParticipant')
}

const currentTab = computed({
  get: () => props.tabId ?? 'default',
  set(tabId) {
    router.push({
      name: 'participants',
      params: tabId === 'default' ? {} : { tabId }
    })
  }
})

function* getExtraTabs() {
  if (hasSpeakerSystems.value)
    yield {
      value: 'speakerHistory',
      text: t('speaker.history')
    }
  if (canViewMeetingInvite.value)
    yield {
      value: 'invites',
      text: t('invites.invites')
    }
}

const tabs = computed(() => {
  return [
    {
      value: 'default',
      text: t('meeting.participants')
    },
    {
      value: 'groups',
      text: t('meeting.groups.groups')
    },
    ...getExtraTabs()
  ]
})

/* Filter for RoleMatrix */
const participantFilter = reactive<{
  groupRoles: number[]
  roles: string[]
  search: string | null
}>({
  groupRoles: [],
  roles: [],
  search: null
})

// Allow group role filtering
const { groupRoles } = useMeetingGroups(() => props.meetingId)
const { anyGroupMembership } = useGroupStore()
const groupRoleItems = computed(() =>
  groupRoles.value.map((gr) => ({ value: gr.pk, title: gr.title }))
)

function filterParticipants(_value: unknown, _query: string, item: any) {
  const { groupRoles, roles, search } = participantFilter
  if (search) {
    const u = getUser(item.raw.user)
    if (!u) return false
    const joined = `${getFullName(u)} ${u.email ?? ''}`.toLocaleLowerCase()
    if (!joined.includes(search.toLocaleLowerCase())) return false
  }
  return (
    roles.every((r) => item.raw[r] === true) &&
    groupRoles.every((r) =>
      anyGroupMembership(
        (gm) =>
          gm.m === props.meetingId && gm.role === r && gm.user === item.raw.user
      )
    )
  )
}
</script>

<template>
  <MeetingToolbar>
    <v-spacer />
    <v-tabs v-model="currentTab" :items="tabs" />
  </MeetingToolbar>
  <v-row>
    <v-col>
      <v-window v-model="currentTab" :touch="false">
        <v-window-item value="default">
          <RoleMatrix
            :admin="!!canChangeRoles"
            :cols="matrixCols"
            :contentType="meetingType"
            :filter="filterParticipants"
            :icons="roleIcons"
            :pk="meetingId"
            :readonly-roles="readonlyRoles"
            :remove-confirm="removeConfirm"
          >
            <template #filter="{ columnDescriptions }">
              <div class="d-flex ga-1">
                <v-text-field
                  label="Sök"
                  class="w-50"
                  clearable
                  v-model="participantFilter.search"
                />
                <v-select
                  v-if="groupRoleItems.length"
                  chips
                  class="w-50 d-none d-sm-block"
                  clearable
                  :items="groupRoleItems"
                  :label="$t('meeting.filterOnlyGroupRoles')"
                  multiple
                  v-model="participantFilter.groupRoles"
                />
                <v-select
                  chips
                  class="w-50 d-none d-sm-block"
                  clearable
                  :items="
                    columnDescriptions.map((cd) => ({
                      value: cd.name,
                      title: cd.title
                    }))
                  "
                  :label="$t('meeting.filterOnlyRoles')"
                  multiple
                  v-model="participantFilter.roles"
                />
              </div>
            </template>
          </RoleMatrix>
          <div v-if="canChangeRoles" class="d-flex flex-wrap mt-6 ga-1">
            <UserSearch
              v-if="orgStore.isOrganisationManager"
              :label="$t('meeting.addParticipant')"
              class="flex-grow-1"
              @submit="addUser"
              :disabled-reason="userDisabledReason"
              :hint="$t('invites.addUserInvitesWarning')"
            />
            <div v-else class="flex-grow-1">
              <i18n-t keypath="invites.invitesGoTo">
                <template #link>
                  <router-link
                    to="participants"
                    @click.prevent="currentTab = 'invites'"
                  >
                    {{ $t('invites.invites').toLocaleLowerCase() }}
                  </router-link>
                </template>
              </i18n-t>
            </div>
            <div class="ms-auto d-flex justify-end">
              <v-menu>
                <template #activator="{ props }">
                  <v-btn
                    color="primary"
                    prepend-icon="mdi-download"
                    :text="$t('download')"
                    variant="tonal"
                    v-bind="props"
                  />
                </template>
                <v-list>
                  <v-list-item
                    :href="getDownloadUrl('csv')"
                    append-icon="mdi-file-download"
                    :title="`${t('meeting.participants')} (CSV)`"
                  />
                  <v-list-item
                    :href="getDownloadUrl('json')"
                    append-icon="mdi-file-download"
                    :title="`${t('meeting.participants')} (JSON)`"
                  />
                </v-list>
              </v-menu>
            </div>
          </div>
        </v-window-item>

        <v-window-item value="groups">
          <MeetingGroupsTab :meeting-id="meetingId" />
        </v-window-item>

        <v-window-item value="speakerHistory" v-if="hasSpeakerSystems">
          <SpeakerHistory />
        </v-window-item>

        <v-window-item value="invites" v-if="canViewMeetingInvite">
          <InvitationsTab @denied="currentTab = 'default'" />
        </v-window-item>
      </v-window>
    </v-col>
  </v-row>
</template>
