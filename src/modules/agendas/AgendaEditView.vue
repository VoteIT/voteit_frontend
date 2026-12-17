<script lang="ts" setup>
import { computed, ref, shallowReactive, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogAlert, dialogQuery, tagify } from '@/utils'
import { isApiError } from '@/utils/restApi'
import { ThemeColor } from '@/utils/types'
import DefaultDialog from '@/components/DefaultDialog.vue'
import Headline from '@/components/Headline.vue'
import QueryDialog from '@/components/QueryDialog.vue'
import DataTableSelectAll from '@/components/DataTableSelectAll.vue'
import useErrorHandler from '@/composables/useErrorHandler'
import usePermission from '@/composables/usePermission'

import MeetingToolbar from '../meetings/MeetingToolbar.vue'
import useMeeting from '../meetings/useMeeting'
import useMeetingTitle from '../meetings/useMeetingTitle'
import { MeetingState } from '../meetings/types'

import useAgenda from './useAgenda'
import useAgendaStore from './useAgendaStore'
import useAgendaTags from './useAgendaTags'
import { AgendaItem, AgendaState } from './types'
import { canDeleteAgendaItem, hasOngoingPolls } from './rules'
import { agendaItemType } from './contentTypes'
import AgendaOrdering from './AgendaOrdering.vue'

const props = defineProps<{
  meetingId: number
}>()

const { t } = useI18n()
const agendaTag = ref<string | undefined>(undefined)
const meetingId = toRef(props, 'meetingId')
const { isModerator, meeting } = useMeeting(meetingId)
const { createAgendaItem } = useAgendaStore()
const { agenda, filteredAgenda } = useAgenda(meetingId, agendaTag)
const { getState, getStateList } = agendaItemType.sm

const setableStates = computed(() =>
  getStateList((s) => s.state !== AgendaState.Archived)
)
const { handled, handler } = useErrorHandler({
  target: 'dialog'
})

usePermission(isModerator, { to: computed(() => ({ name: 'meeting' })) })
useMeetingTitle(meetingId, t('agenda.agenda'))

const pages = shallowReactive({
  current: 1,
  itemsPerPage: 25
})
/**
 * Go to a specifik agenda item by setting page on the data-table.
 */
function goToAgendaItem(ai: number) {
  const index = agenda.value.findIndex(({ pk }) => pk === ai)
  pages.current = Math.floor(index / pages.itemsPerPage) + 1
}

const adding = shallowReactive({
  title: '',
  submitting: false,
  error: ''
})
async function addAgendaItem() {
  adding.submitting = true
  adding.error = ''
  try {
    const { pk } = await createAgendaItem(meetingId.value, adding.title)
    goToAgendaItem(pk)
    adding.title = ''
  } catch {
    adding.error = "Couldn't create agenda item"
  }
  adding.submitting = false
}

const bulkEdit = shallowReactive({
  selected: [] as number[],
  working: false
})
/**
 * Keep track of available items and clear non-existing from selected
 */
watch(filteredAgenda, (items) => {
  const existingIds = new Set(items.map((ai) => ai.pk))
  bulkEdit.selected = bulkEdit.selected.filter((id) => existingIds.has(id))
})

const selectedAgendaItems = computed(() =>
  filteredAgenda.value.filter((ai) => bulkEdit.selected.includes(ai.pk))
)

function isRejected(
  settled: PromiseSettledResult<unknown>
): settled is PromiseRejectedResult {
  return settled.status === 'rejected'
}

function getRejectedDescriptions(settled: PromiseSettledResult<unknown>[]) {
  const rejectedDescriptions = settled.filter(isRejected).map(({ reason }) => {
    if (isApiError(reason) && reason.data && typeof reason.data === 'object')
      return Object.values(reason.data)[0]
    return t('error.unknown')
  })
  return [...new Set(rejectedDescriptions)]
}

async function actionOnSelected(
  fn: (ai: AgendaItem) => Promise<any>,
  confirm?: string
) {
  if (bulkEdit.working) return
  bulkEdit.working = true
  if (
    confirm &&
    !(await dialogQuery({
      title: confirm,
      theme: ThemeColor.Warning
    }))
  ) {
    bulkEdit.working = false
    return
  }
  const settled = await Promise.allSettled(selectedAgendaItems.value.map(fn))
  const rejectedDescriptions = getRejectedDescriptions(settled)
  if (rejectedDescriptions.length)
    dialogAlert(
      t(
        'agenda.changeManyFailed',
        { reason: rejectedDescriptions.join(', ') },
        rejectedDescriptions.length
      )
    )
  bulkEdit.working = false
}

async function deleteSelected() {
  bulkChanging.value = true
  await handled(() =>
    agendaItemType.api.listAction('bulk-delete', {
      meeting: meetingId.value,
      agenda_items: bulkEdit.selected
    })
  )
  bulkChanging.value = false
}

function patchAgendaItem(ai: AgendaItem, data: Partial<AgendaItem>) {
  agendaItemType.api.patch(ai.pk, data)
}

const bulkChanging = ref(false)
async function patchSelected(data: Partial<AgendaItem>) {
  bulkChanging.value = true
  await handled(() =>
    agendaItemType.api.listAction('bulk-change', {
      meeting: meetingId.value,
      agenda_items: bulkEdit.selected,
      ...data
    })
  )
  bulkChanging.value = false
}

/* TAGS */
const { agendaTags } = useAgendaTags(agenda)
const allSelectedTags = useAgendaTags(selectedAgendaItems).agendaTags
// const bulkTags = ref(allSelectedTags.value)
const bulkTags = computed({
  get() {
    return allSelectedTags.value
  },
  set(tags) {
    // Make sure to remove filter if filtered tag is removed
    if (agendaTag.value && !tags.includes(agendaTag.value))
      agendaTag.value = undefined
    // Compare to all selected tags to find what's changed
    allSelectedTags.value
      .filter((tag) => !tags.includes(tag))
      .map(tagBulkRemove)
    tags.filter((tag) => !allSelectedTags.value.includes(tag)).map(tagBulkAdd)
  }
})

function isBulkAllSelected(tag: string) {
  return selectedAgendaItems.value.every((ai) => ai.tags.includes(tag))
}
function tagBulkRemove(tag: string) {
  actionOnSelected(async ({ tags, pk }) => {
    if (!tags.includes(tag)) return
    await agendaItemType.api.patch(pk, { tags: tags.filter((t) => t !== tag) })
  })
}
function tagBulkAdd(tag: string) {
  tag = tagify(tag)
  actionOnSelected(async ({ tags, pk }) => {
    if (tags.includes(tag)) return
    await agendaItemType.api.patch(pk, { tags: [...tags, tag] })
  })
}
/* END TAGS */

const setTitle = handler(
  ({ pk }: AgendaItem, title: string) =>
    agendaItemType.api.patch(pk, { title }),
  'title'
)

/**
 * Selected agenda items that can't leave ongoing state, because they have ongoing polls.
 */
const lockedOngoing = computed(() =>
  selectedAgendaItems.value.filter(
    (ai) => ai.state === AgendaState.Ongoing && hasOngoingPolls(ai)
  )
)

/**
 * Used to disable state selection if no selected AI can change to that state
 * (already that state, or locked in ongoing by ongoing polls),
 * of if target is ongoing and meeting is not ongoing,
 */
function canSetState(target: AgendaState) {
  return (
    selectedAgendaItems.value.some(
      (ai) => ai.state !== target && !lockedOngoing.value.includes(ai)
    ) &&
    !(
      target === AgendaState.Ongoing &&
      meeting.value?.state !== MeetingState.Ongoing
    )
  )
}

function tagFilter(tags: string | string[], query: string) {
  if (!Array.isArray(tags)) tags = [tags]
  return tags.includes(query)
}
</script>

<template>
  <MeetingToolbar :title="$t('agenda.agenda')">
    <v-spacer />
    <DefaultDialog :title="$t('agenda.ordering')">
      <template #activator="{ props }">
        <v-btn
          v-bind="props"
          color="primary"
          :disabled="agenda.length < 2"
          prepend-icon="mdi-reorder-horizontal"
          :text="$t('agenda.ordering')"
        />
      </template>
      <template #default="{ close }">
        <AgendaOrdering @saved="close" />
      </template>
    </DefaultDialog>
  </MeetingToolbar>
  <div class="d-flex align-center" v-if="agendaTags.length < 5">
    <v-chip-group v-model="agendaTag">
      <v-chip
        v-for="tag in agendaTags"
        :key="tag"
        color="primary"
        size="small"
        :text="tag"
        :value="tag"
      />
    </v-chip-group>
    <v-chip
      v-if="agendaTag"
      color="warning"
      prepend-icon="mdi-close"
      size="small"
      :text="$t('clear')"
      @click="agendaTag = undefined"
    />
  </div>
  <v-select
    v-else
    v-model="agendaTag"
    :label="$t('agenda.filterOnTag')"
    :items="agendaTags"
    hide-details
    clearable
    density="compact"
    class="mb-1"
    style="max-width: 280px"
    variant="outlined"
  />
  <v-data-table
    :headers="[
      { title: $t('state'), key: 'state' },
      { title: $t('title'), key: 'title' },
      {
        title: $t('tags'),
        key: 'tags',
        sortable: false
      },
      { title: $t('proposal.proposals'), key: 'block_proposals' },
      { title: $t('discussion.discussions'), key: 'block_discussion' },
      { title: '', key: 'pk', sortable: false, align: 'end' }
    ]"
    show-select
    v-model="bulkEdit.selected"
    v-model:items-per-page="pages.itemsPerPage"
    v-model:page="pages.current"
    item-value="pk"
    :custom-filter="tagFilter"
    :search="agendaTag"
    :filter-keys="['tags']"
    :items="agenda"
    class="mb-2"
  >
    <template
      #header.data-table-select="{ allSelected, someSelected, selectAll }"
    >
      <DataTableSelectAll
        v-model="bulkEdit.selected"
        v-bind="{ allSelected, someSelected, selectAll }"
      />
    </template>
    <template #no-data>
      <em class="text-secondary">
        {{ $t('agenda.editNoItems') }}
      </em>
    </template>
    <template #item.state="{ value }">
      <v-icon size="small" :icon="getState(value)?.icon" />
    </template>
    <template #item.title="{ item, value }">
      <Headline
        clickToEdit
        hide-details
        :maxlength="100"
        :modelValue="value"
        tag="h4"
        @update:modelValue="setTitle(item, $event)"
      />
    </template>
    <template #header.tags>
      <v-tooltip :text="$t('agenda.helpEditTags')" location="top">
        <template #activator="{ props }">
          <span v-bind="props" class="text-no-wrap">
            {{ $t('tags') }} <v-icon icon="mdi-help-circle" />
          </span>
        </template>
      </v-tooltip>
    </template>
    <template #item.tags="{ value }">
      <v-chip-group v-model="agendaTag">
        <v-chip
          v-for="tag in value"
          :key="tag"
          color="primary"
          size="small"
          :text="tag"
          :value="tag"
        />
      </v-chip-group>
    </template>
    <template #item.block_proposals="{ item, value }">
      <v-switch
        :modelValue="!value"
        hide-details
        color="primary"
        @update:modelValue="patchAgendaItem(item, { block_proposals: !$event })"
      />
    </template>
    <template #item.block_discussion="{ item, value }">
      <v-switch
        :modelValue="!value"
        hide-details
        color="primary"
        @update:modelValue="
          patchAgendaItem(item, { block_discussion: !$event })
        "
      />
    </template>
    <template #item.pk="{ item, value }">
      <QueryDialog
        v-if="canDeleteAgendaItem(item)"
        color="warning"
        :text="$t('agenda.deleteItemConfirm')"
        :confirm="() => agendaItemType.api.delete(value)"
      >
        <template #activator="{ props }">
          <v-btn
            color="warning"
            prepend-icon="mdi-delete"
            size="small"
            :text="$t('content.delete')"
            v-bind="props"
          />
        </template>
      </QueryDialog>
    </template>
  </v-data-table>
  <v-expand-transition>
    <v-sheet
      v-if="selectedAgendaItems.length"
      :border="true"
      class="pa-4 d-flex flex-column ga-2"
      rounded
    >
      <h2>
        {{ $t('agenda.changeMany', selectedAgendaItems.length) }}
      </h2>
      <div>
        <QueryDialog
          color="warning"
          :text="$t('agenda.deleteSelectedConfirm', bulkEdit.selected.length)"
          :confirm="deleteSelected"
        >
          <template #activator="{ props }">
            <v-btn
              color="warning"
              :disabled="bulkChanging"
              prepend-icon="mdi-delete"
              :text="$t('content.delete')"
              v-bind="props"
            />
          </template>
        </QueryDialog>
      </div>
      <v-alert
        v-if="lockedOngoing.length"
        density="compact"
        :text="$t('agenda.cantLeaveOngoing', lockedOngoing.length)"
        type="warning"
      />
      <div class="d-flex flex-wrap ga-1">
        <v-btn
          color="primary"
          :disabled="bulkChanging || !canSetState(state.state)"
          :key="state.state"
          :prepend-icon="state.icon"
          v-for="state in setableStates"
          :text="`${$t('agenda.setTo')} ${state.translate($t)}`"
          @click="patchSelected({ state: state.state })"
        />
      </div>
      <div class="d-flex flex-wrap ga-1">
        <v-btn
          color="success"
          :disabled="bulkChanging"
          prepend-icon="mdi-text-box-check"
          :text="$t('agenda.allowProposals')"
          @click="patchSelected({ block_proposals: false })"
        />
        <v-btn
          color="warning"
          :disabled="bulkChanging"
          prepend-icon="mdi-text-box-remove"
          :text="$t('agenda.blockProposals')"
          @click="patchSelected({ block_proposals: true })"
        />
      </div>
      <div class="d-flex flex-wrap ga-1">
        <v-btn
          color="success"
          :disabled="bulkChanging"
          prepend-icon="mdi-comment-check"
          :text="$t('agenda.allowDiscussion')"
          @click="patchSelected({ block_discussion: false })"
        />
        <v-btn
          color="warning"
          :disabled="bulkChanging"
          prepend-icon="mdi-comment-off"
          :text="$t('agenda.blockDiscussion')"
          @click="patchSelected({ block_discussion: true })"
        />
      </div>
      <div class="mt-4">
        <v-combobox
          v-model="bulkTags"
          :items="agendaTags"
          hide-details
          :label="$t('tags')"
          multiple
          variant="outlined"
        >
          <template #chip="{ item, props }">
            <v-chip
              v-bind="props"
              :color="isBulkAllSelected(item.value) ? 'primary' : 'secondary'"
              @click.stop="tagBulkAdd(item.value)"
              closable
            />
          </template>
        </v-combobox>
      </div>
    </v-sheet>
  </v-expand-transition>
  <v-divider class="mt-6 mb-2" />
  <h2 class="mb-2">{{ $t('agenda.newItem') }}</h2>
  <form class="d-flex" id="agenda-add-form" @submit.prevent="addAgendaItem">
    <v-text-field
      class="flex-grow-1 rounded-0"
      :error="!!adding.error"
      hide-details
      :label="$t('title')"
      maxlength="100"
      variant="outlined"
      v-model="adding.title"
      @update:model-value="adding.error = ''"
    />
    <v-btn
      class="rounded-s-0"
      color="primary"
      :disabled="!adding.title"
      :loading="adding.submitting"
      prepend-icon="mdi-plus"
      :text="$t('add')"
      type="submit"
    />
  </form>
  <v-messages
    :active="!!adding.error"
    class="mt-1 px-4"
    color="error"
    :messages="adding.error"
    role="alert"
  />
</template>

<style lang="sass" scoped>
#agenda-add-form
  .v-btn
    height: auto

  :deep(.v-field)
    border-top-right-radius: 0
    border-bottom-right-radius: 0
</style>
