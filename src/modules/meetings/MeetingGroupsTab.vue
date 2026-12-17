<script lang="ts" setup>
import { flatmap, sorted } from 'itertools'
import { computed, provide, reactive, shallowRef, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogAlert, dialogQuery, getFullName, minTime } from '@/utils'
import { PickByType, ThemeColor } from '@/utils/types'
import { getApiLink } from '@/utils/restApi'
import Tag from '@/components/Tag.vue'
import DefaultDialog from '@/components/DefaultDialog.vue'
import QueryDialog from '@/components/QueryDialog.vue'
import ButtonWithDropdown from '@/components/ButtonWithDropdown.vue'
import useRules from '@/composables/useRules'
import useErrorHandler from '@/composables/useErrorHandler'
import DefaultForm from '@/components/DefaultForm.vue'
import TagEdit from '@/components/TagEdit.vue'
import DataTableSelectAll from '@/components/DataTableSelectAll.vue'

import useAuthStore from '../auth/useAuthStore'
import useUserDetails from '../organisations/useUserDetails'

import useMeeting from './useMeeting'
import useMeetingGroups from './useMeetingGroups'
import { meetingGroupType } from './contentTypes'
import {
  BulkDeleteGroupsResult,
  GroupDeleteBlockers,
  GroupDeleteInfo,
  MeetingGroup,
  MeetingGroupColumn,
  MeetingState
} from './types'
import {
  describeBlockers,
  describeDetach,
  getDeleteBlockers,
  isBlocked
} from './groupDeletion'
import GroupMemberships from './GroupMemberships.vue'
import { groupImportRule } from './groupImportRule'
import { meetingGroupTablePlugins } from './registry'
import { TagClickHandlerKey, TagsKey } from './useTags'

const props = defineProps<{ meetingId: number }>()

const { t } = useI18n()
const meetingId = toRef(props, 'meetingId')
const { meeting } = useMeeting(meetingId)
const { meetingGroups, canChangeMeeting } = useMeetingGroups(meetingId)
const authStore = useAuthStore()
const { getUser } = useUserDetails(meetingId)
const rules = useRules(t)

const groupFilter = reactive<{
  mine: boolean
  open: boolean
  search: string | null
}>({
  mine: false,
  open: false,
  search: null
})

// Set search query on tag click
provide(TagClickHandlerKey, (tag) => {
  groupFilter.open = true
  groupFilter.search = '#' + tag
})

function searchGroup({
  tags,
  title,
  members
}: (typeof meetingGroups.value)[number]) {
  if (!groupFilter.search) return true
  const query = groupFilter.search.toLowerCase()
  // Start by title search (cheapest)
  if (title.toLowerCase().includes(query)) return true
  // Tags are always lowercase
  if (tags.some((tag) => ('#' + tag).includes(query))) return true
  // Lastly, search members
  return members.some((id) => {
    const user = getUser(id)
    if (!user) return false
    return (
      !!user.userid?.includes(query) ||
      getFullName(user).toLowerCase().includes(query)
    )
  })
}

const orderedMeetingGroups = computed(() => {
  return sorted(
    meetingGroups.value.map((g) => ({
      ...g,
      isMember: g.members.includes(authStore.user!.pk)
    })),
    (mg) => mg.isMember,
    true // Reversed
  )
})

function customFilter(_value: unknown, _query: string, item: any) {
  const g = item.raw as (typeof orderedMeetingGroups)['value'][number]
  const { mine, search } = groupFilter
  if (mine && !g.isMember) return false
  return !search || searchGroup(g)
}

const columns = computed(() => {
  if (!meeting.value) return []
  const plugins = meetingGroupTablePlugins.getActivePlugins(meeting.value)
  let columns: MeetingGroupColumn[] = []
  for (const plugin of plugins) {
    columns = plugin.transform(columns, meeting.value)
  }
  return columns.map((col) => ({
    ...col,
    count: col.getCount?.(),
    description: col.getDescription?.(t),
    title: col.getTitle(t)
  }))
})
const ITEMS_PER_PAGE = 20

const headers = computed(() => {
  const h: { title: string; key: string; sortable: boolean }[] = [
    { title: t('name'), key: 'title', sortable: true },
    { title: t('meeting.groups.members'), key: 'members', sortable: false },
    ...groupSwitches.value.map((sw) => ({
      title: '',
      key: sw.prop,
      sortable: false
    })),
    ...columns.value.map((col) => ({
      title: '',
      key: col.name,
      sortable: false
    }))
  ]
  if (allTags.value.size)
    h.push({ title: t('tags'), key: 'tags', sortable: false })
  if (canChangeMeeting.value)
    h.push({ title: '', key: 'actions', sortable: false })
  return h
})

const groupImportMultiline = groupImportRule(rules)

const { handled, handler, handleRestError } = useErrorHandler({
  target: 'dialog'
})

/**
 * Request group import, then report how many groups were created and updated.
 * Errors are handled by the form.
 */
async function createGroups(data: { groups: string }) {
  const result = await minTime(
    meetingGroupType.api.listAction<{ created: number; updated: number }>(
      'bulk-create',
      {
        meeting: meetingId.value,
        ...data
      }
    ),
    500
  )
  // Not awaited, so the import dialog closes behind the alert
  dialogAlert(t('meeting.groups.importResult', result), ThemeColor.Success)
}

// Provide tag autocompletion
const allTags = computed(
  () => new Set(flatmap(meetingGroups.value, (group) => group.tags))
)
provide(TagsKey, allTags)

/**
 * An emptied number field holds an empty string, but the API requires null
 */
function emptyVotesToNull(data: Partial<MeetingGroup>): Partial<MeetingGroup> {
  return (data.votes as unknown) === '' ? { ...data, votes: null } : data
}

async function createGroup(data: Partial<MeetingGroup>) {
  if (!authStore.user) throw new Error('User not authenticated')
  await meetingGroupType.api.add({
    ...emptyVotesToNull(data),
    meeting: meetingId.value
    // body: '',
    // tags: [],
  })
}

function changeGroup(pk: number) {
  return (data: Partial<MeetingGroup>) =>
    meetingGroupType.api.patch(pk, emptyVotesToNull(data))
}

function alertBlocked(title: string, blocked: GroupDeleteBlockers) {
  return dialogAlert(
    t('meeting.groups.deleteBlocked', {
      title,
      reasons: describeBlockers(t, blocked)
    })
  )
}

async function deleteGroup(group: MeetingGroup) {
  try {
    await meetingGroupType.api.delete(group.pk)
  } catch (e) {
    // Something was added after we checked
    const blocked = getDeleteBlockers(e)
    if (blocked) await alertBlocked(group.title, blocked)
    else handleRestError(e)
  }
}

async function confirmDeleteGroup(group: MeetingGroup) {
  const info = await handled(() =>
    meetingGroupType.api.action<GroupDeleteInfo>(
      'delete-info',
      group.pk,
      undefined,
      { method: 'get' }
    )
  )
  if (!info) return
  if (isBlocked(info)) return alertBlocked(group.title, info.blocked)
  const confirm = t('meeting.groups.deleteConfirm', { ...group })
  const warning = describeDetach(t, info.detach)
  if (
    await dialogQuery({
      title: warning ? `${confirm}\n\n${warning}` : confirm,
      theme: ThemeColor.Warning
    })
  )
    await deleteGroup(group)
}

/**
 * Switches to handle group settings for post_as, etc
 */
type GroupBoolean = keyof PickByType<MeetingGroup, boolean>

const groupSwitches = computed<
  {
    description: string
    prop: GroupBoolean
    title: string
  }[]
>(() => {
  if (!canChangeMeeting.value) return []
  return [
    {
      description: t('meeting.groups.showOnSpeakerDescription'),
      prop: 'show_on_speaker',
      title: t('meeting.groups.showOnSpeaker')
    },
    {
      description: t('meeting.groups.postAsDescription'),
      prop: 'post_as',
      title: t('meeting.groups.postAs')
    }
  ]
})

async function toggleGroupProp(group: MeetingGroup, prop: GroupBoolean) {
  const patchData: Partial<MeetingGroup> = {}
  patchData[prop] = !group[prop]
  await handled(() => meetingGroupType.api.patch(group.pk, patchData), prop)
}

// Multi delete, only allowed in upcoming meetings
const canBulkDelete = computed(
  () => canChangeMeeting.value && meeting.value?.state === MeetingState.Upcoming
)
const selected = shallowRef<number[]>([])

watch(canBulkDelete, (value) => {
  if (!value) selected.value = []
})

// Clear stale selections when a group is deleted individually
watch(meetingGroups, (groups) => {
  const existingIds = new Set(groups.map((g) => g.pk))
  selected.value = selected.value.filter((id) => existingIds.has(id))
})

const deleteSelected = handler(async () => {
  const { skipped } =
    await meetingGroupType.api.listAction<BulkDeleteGroupsResult>(
      'bulk-delete',
      {
        meeting: meetingId.value,
        pks: selected.value
      }
    )
  // Keep skipped groups selected, so they can be dealt with
  selected.value = skipped.map((g) => g.pk)
  if (skipped.length)
    await dialogAlert(
      [
        t('meeting.groups.deleteSelectedSkipped', skipped.length),
        ...skipped.map((g) => `${g.title}: ${describeBlockers(t, g.blocked)}`)
      ].join('\n')
    )
}, 'pks')
</script>

<template>
  <div>
    <v-alert type="info" class="mb-4">
      {{ $t('meeting.groups.help') }}
    </v-alert>
    <v-toolbar
      class="rounded-t"
      color="secondary"
      :title="$t('meeting.groups.groups')"
    >
      <v-btn
        class="mr-2 d-none d-md-inline"
        :variant="groupFilter.open ? 'elevated' : 'text'"
        @click="groupFilter.open = !groupFilter.open"
        :color="groupFilter.open ? 'secondary-lighten-2' : undefined"
      >
        <v-icon start>mdi-filter-menu</v-icon>
        {{ $t('filter') }}
      </v-btn>
      <template v-if="canChangeMeeting">
        <DefaultDialog :title="$t('meeting.groups.import')">
          <template #activator="{ props }">
            <v-btn
              prepend-icon="mdi-file-import"
              :text="$t('meeting.groups.import')"
              v-bind="props"
            />
          </template>
          <template #default="{ close }">
            <v-alert
              type="info"
              class="mb-2"
              :text="
                meeting?.group_votes_active
                  ? $t('meeting.groups.importWithVotesHelp')
                  : $t('meeting.groups.importHelp')
              "
            />
            <DefaultForm
              :handler="createGroups"
              :modelValue="{ groups: '' }"
              @done="close"
            >
              <template #default="{ errors, formData }">
                <v-textarea
                  :label="$t('meeting.groups.groups')"
                  :error-messages="errors.groups"
                  :rules="[rules.required, groupImportMultiline]"
                  v-model="formData.groups"
                />
              </template>
              <template #buttons="{ disabled, submitting }">
                <div class="text-right">
                  <v-btn
                    color="primary"
                    :disabled="disabled"
                    :loading="submitting"
                    prepend-icon="mdi-send"
                    :text="$t('meeting.groups.import')"
                    type="submit"
                  />
                </div>
              </template>
            </DefaultForm>
          </template>
        </DefaultDialog>
        <v-menu v-if="orderedMeetingGroups.length">
          <template #activator="{ props }">
            <v-btn
              prepend-icon="mdi-download"
              :text="$t('download')"
              v-bind="props"
            />
          </template>
          <v-list>
            <v-list-item
              append-icon="mdi-file-download"
              :title="$t('meeting.groups.groups') + ' (CSV)'"
              :href="getApiLink(`export-meeting-groups/${meetingId}/csv/`)"
            />
            <v-list-item
              append-icon="mdi-file-download"
              :title="$t('meeting.groups.groups') + ' (JSON)'"
              :href="getApiLink(`export-meeting-groups/${meetingId}/json/`)"
            />
          </v-list>
        </v-menu>
        <DefaultDialog :title="$t('meeting.groups.new')">
          <template #activator="{ props }">
            <v-btn
              prepend-icon="mdi-account-multiple-plus"
              :text="$t('meeting.groups.create')"
              v-bind="props"
            />
          </template>
          <template #default="{ close }">
            <DefaultForm
              :handler="createGroup"
              :model-value="{ title: '', body: '', tags: [], votes: null }"
              :saveText="$t('meeting.groups.create')"
              v-slot="{ errors, formData }"
              @done="close"
            >
              <v-text-field
                :error-messages="errors.title"
                :label="$t('name')"
                :rules="[rules.maxLength(100), rules.required]"
                v-model="formData.title"
              />
              <v-textarea
                :error-messages="errors.body"
                :label="$t('textBody')"
                v-model="formData.body"
              />
              <TagEdit :label="$t('tags')" v-model="formData.tags" />
              <v-text-field
                v-if="meeting?.group_votes_active"
                :error-messages="errors.votes"
                :label="$t('meeting.groups.votes')"
                min="0"
                :rules="[rules.min(0)]"
                type="number"
                v-model.number="formData.votes"
              />
            </DefaultForm>
          </template>
        </DefaultDialog>
      </template>
    </v-toolbar>
    <v-expand-transition>
      <v-sheet v-show="groupFilter.open" color="secondary" class="rounded-b">
        <div class="pa-4">
          <v-text-field
            :label="$t('search')"
            v-model="groupFilter.search"
            clearable
          />
          <v-switch
            :label="$t('meeting.groups.filterMine')"
            hide-details
            v-model="groupFilter.mine"
          />
        </div>
      </v-sheet>
    </v-expand-transition>
    <v-data-table
      :custom-filter="customFilter"
      :headers="headers"
      :hide-default-footer="orderedMeetingGroups.length <= ITEMS_PER_PAGE"
      :items="orderedMeetingGroups"
      :sort-by="[{ key: 'title' }]"
      :items-per-page="ITEMS_PER_PAGE"
      item-value="pk"
      :show-select="canBulkDelete"
      search=" "
      :row-props="
        ({ item }) => ({
          class: { 'bg-secondary-lighten-2': (item as any).isMember }
        })
      "
      v-model="selected"
    >
      <template
        #header.data-table-select="{ allSelected, someSelected, selectAll }"
      >
        <DataTableSelectAll
          v-model="selected"
          v-bind="{ allSelected, someSelected, selectAll }"
        />
      </template>
      <template
        v-for="sw in groupSwitches"
        #[`header.${sw.prop}`]
        :key="sw.prop"
      >
        {{ sw.title }}
        <v-tooltip :text="sw.description" location="top">
          <template #activator="{ props }">
            <v-icon icon="mdi-help-circle" v-bind="props" class="ml-1 my-n2" />
          </template>
        </v-tooltip>
      </template>

      <template v-for="col in columns" #[`header.${col.name}`] :key="col.name">
        {{ col.title
        }}<span v-if="col.count !== undefined"> ({{ col.count }})</span>
        <v-tooltip
          v-if="col.description"
          :text="col.description"
          location="top"
        >
          <template #activator="{ props }">
            <v-icon icon="mdi-help-circle" v-bind="props" class="ml-1 my-n2" />
          </template>
        </v-tooltip>
      </template>

      <template #item.members="{ item }">
        {{ (item as any).members.length || '-' }}
        <DefaultDialog
          v-if="(item as any).members.length || canChangeMeeting"
          :title="$t('meeting.groups.membersIn', { ...(item as any) })"
        >
          <template #activator="{ props }">
            <v-btn
              color="secondary"
              class="ml-2"
              size="small"
              :text="canChangeMeeting ? $t('handle') : $t('show')"
              v-bind="props"
            />
          </template>
          <GroupMemberships :group="item as any" :editable="canChangeMeeting" />
        </DefaultDialog>
      </template>

      <template
        v-for="sw in groupSwitches"
        #[`item.${sw.prop}`]="{ item }"
        :key="sw.prop"
      >
        <v-switch
          color="primary"
          hide-details
          :model-value="(item as any)[sw.prop]"
          @click="toggleGroupProp(item as any, sw.prop)"
        />
      </template>

      <template
        v-for="col in columns"
        #[`item.${col.name}`]="{ item }"
        :key="col.name"
      >
        {{ col.getValue?.(item as any) }}
        <component
          v-if="col.component"
          :is="col.component"
          :group="item as any"
        />
      </template>

      <template v-if="allTags.size" #item.tags="{ item }">
        <Tag
          v-for="tag in (item as any).tags"
          :key="tag"
          :name="tag"
          class="mr-1"
        />
      </template>

      <template v-if="canChangeMeeting" #item.actions="{ item }">
        <div class="text-right">
          <DefaultDialog :title="$t('meeting.groups.edit')">
            <template #activator="{ props }">
              <ButtonWithDropdown
                variant="flat"
                color="primary"
                size="small"
                :text="$t('edit')"
                v-bind="props"
              >
                <v-list density="compact">
                  <v-list-item
                    base-color="warning"
                    :title="$t('content.delete')"
                    @click="confirmDeleteGroup(item as any)"
                  />
                </v-list>
              </ButtonWithDropdown>
            </template>
            <template #default="{ close }">
              <DefaultForm
                :handler="changeGroup((item as any).pk)"
                :modelValue="{ ...(item as any) }"
                @done="close"
                v-slot="{ errors, formData }"
              >
                <v-text-field
                  :error-messages="errors.title"
                  :label="$t('name')"
                  :rules="[rules.maxLength(100), rules.required]"
                  v-model="formData.title!"
                />
                <v-textarea
                  :error-messages="errors.body"
                  :label="$t('textBody')"
                  v-model="formData.body!"
                />
                <TagEdit :label="$t('tags')" v-model="formData.tags" />
                <v-text-field
                  v-if="meeting?.group_votes_active"
                  :error-messages="errors.votes"
                  :label="$t('meeting.groups.votes')"
                  min="0"
                  :rules="[rules.min(0)]"
                  type="number"
                  v-model.number="formData.votes"
                />
              </DefaultForm>
            </template>
          </DefaultDialog>
        </div>
      </template>
    </v-data-table>
    <v-expand-transition>
      <div v-if="canBulkDelete && selected.length">
        <v-sheet
          :border="true"
          class="mt-3 pa-4 d-flex flex-column ga-2"
          rounded
        >
          <h2>{{ $t('meeting.groups.count', selected.length) }}</h2>
          <div>
            <QueryDialog
              color="warning"
              :text="
                $t('meeting.groups.deleteSelectedConfirm', selected.length)
              "
              :confirm="deleteSelected"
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
          </div>
        </v-sheet>
      </div>
    </v-expand-transition>
  </div>
</template>
