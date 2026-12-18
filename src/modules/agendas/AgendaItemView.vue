<script lang="ts" setup>
import { computed, provide, shallowRef, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave } from 'vue-router'

import { openModal } from '@/utils/modal'
import { MenuItem } from '@/utils/types'
import useChannel from '@/socket/useChannel'
import { provideDraftGuard } from '@/composables/useDraftGuard'
import usePermission from '@/composables/usePermission'
import { LastReadKey } from '@/composables/useUnread'

import useDiscussionStore from '../discussions/useDiscussionStore'
import useMeeting from '../meetings/useMeeting'
import useMeetingTitle from '../meetings/useMeetingTitle'
import { TagClickHandlerKey, TagsKey } from '../meetings/useTags'
import { isPollable } from '../proposals/constants'
import EditTextDocumentModalVue from '../proposals/EditProposalTextModal.vue'
import TextDocuments from '../proposals/TextDocuments.vue'
import useProposalStore from '../proposals/useProposalStore'

import AgendaContentTab from './AgendaContentTab.vue'
import AgendaItemToolbar from './AgendaItemToolbar.vue'
import AgendaOverviewTab from './AgendaOverviewTab.vue'
import AgendaPollsTab from './AgendaPollsTab.vue'
import { agendaItemChannel } from './contentTypes'
import { agendaMenuPlugins } from './registry'
import useAgenda from './useAgenda'
import useAgendaFilter from './useAgendaFilter'
import useAgendaItem from './useAgendaItem'
import useAgendaStore from './useAgendaStore'
import useAgendaTabs from './useAgendaTabs'

const props = defineProps<{
  meetingId: number
  agendaId: number
  tab?: string
}>()

const { t } = useI18n()
const { getAiDiscussions } = useDiscussionStore()
const { anyAiProposal, getAiProposals } = useProposalStore()
const { meeting } = useMeeting(() => props.meetingId)
const { agenda } = useAgenda(() => props.meetingId)
const { getAgendaItem, hasNewContent, updateLastRead } = useAgendaStore()
const agendaId = toRef(props, 'agendaId')
const {
  agendaItem,
  agendaItemLastRead,
  canAddDocument,
  canAddPoll,
  canChangeAgendaItem
} = useAgendaItem(agendaId)

// Before everything else that acts on leaving, since this may call it off
provideDraftGuard({
  isSamePage: (to, from) => to.params.aid === from.params.aid,
  getMessage: () => t('discussion.unsentConfirm'),
  isActive: () => !!agendaItem.value
})
const { agendaFilter } = useAgendaFilter()

// The route starts this channel (see its meta.load) but doesn't wait for it -
// switching agenda items would hold the old page for a round trip otherwise,
// and most of what's on this one is already in from the meeting channel. So
// the view says what's still coming, through `loading`.
const { state: channelState } = useChannel(agendaItemChannel, agendaId)
const loading = computed(
  () => channelState.value !== 'subscribed' && channelState.value !== 'failed'
)
provide(LastReadKey, agendaItemLastRead)

const { currentTab, setTab, tabs } = useAgendaTabs(
  agendaId,
  () => props.tab,
  loading
)

const agendaItemExists = computed(() => {
  if (!agenda.value.length) return
  return !props.agendaId || !!agendaItem.value
})
usePermission(agendaItemExists, { to: { name: 'meeting' } })
useMeetingTitle(
  () => props.meetingId,
  computed(() => agendaItem.value?.title ?? t('agenda.item'))
)

const allTags = computed(
  () =>
    new Set(
      [
        ...getAiProposals(props.agendaId),
        ...getAiDiscussions(props.agendaId)
      ].flatMap(({ tags }) => tags)
    )
)
provide(TagsKey, allTags)

const editDescription = shallowRef(false)
watch(agendaId, () => {
  editDescription.value = false
})

const menuItems = computed<MenuItem[]>(() => {
  if (!agendaItem.value) return []
  const items: MenuItem[] = []
  if (canAddPoll.value) {
    items.push({
      disabled: !anyAiProposal(props.agendaId, isPollable),
      title: t('poll.new'),
      prependIcon: 'mdi-star-plus',
      to: { name: 'pollStartAI', params: { aid: props.agendaId } }
    })
  }
  if (canChangeAgendaItem.value) {
    items.push({
      title: t('edit'),
      prependIcon: 'mdi-pencil',
      onClick: async () => {
        await setTab('overview')
        editDescription.value = true
      }
    })
  }
  if (canAddDocument.value) {
    items.push({
      title: t('proposal.textAdd'),
      prependIcon: 'mdi-text-box-plus-outline',
      onClick: async () => {
        openModal({
          title: t('proposal.textAdd'),
          component: EditTextDocumentModalVue
        })
      }
    })
  }
  // Extra menu items from plugins
  if (!meeting.value) return items
  const menuContext = {
    agendaItem: agendaItem.value,
    meeting: meeting.value,
    menu: 'main',
    t
  }
  const pluginMenuItems = agendaMenuPlugins
    .getActivePlugins(meeting.value)
    .flatMap((plugin) => plugin.getItems(menuContext))
  return pluginMenuItems.length ? [...items, '---', ...pluginMenuItems] : items
})

// Only those who opened the proposals and discussion can have read them
let contentOpened = false

function setLastRead(agenda_item: number) {
  if (!contentOpened) return
  // Return if there is no new content
  const ai = getAgendaItem(agenda_item)
  if (!ai || !hasNewContent(ai)) return
  // Failing to record last read shouldn't bother the user
  updateLastRead(agenda_item).catch(console.warn)
}
// Set last read when leaving route.
onBeforeRouteLeave(() => setLastRead(props.agendaId))
watch(
  [agendaId, currentTab],
  ([id, tab], [leaving]) => {
    // Set last read when switching agenda item
    if (leaving !== undefined && leaving !== id) {
      setLastRead(leaving)
      contentOpened = false
    }
    if (tab === 'proposals') contentOpened = true
  },
  { immediate: true }
)

provide(TagClickHandlerKey, async (tagName) => {
  agendaFilter.tag = tagName
  await setTab('proposals')
  window.scrollTo({ top: 0, behavior: 'smooth' })
})
</script>

<template>
  <template v-if="agendaItem">
    <AgendaItemToolbar
      :agenda-item="agendaItem"
      :current-tab="currentTab"
      :menu-items="menuItems"
      :tabs="tabs"
      @select-tab="setTab"
    />
    <!-- Tabs stay mounted once opened, so unsent text survives switching -->
    <v-window
      :key="agendaId"
      class="mx-n1"
      :model-value="currentTab"
      :touch="false"
    >
      <v-window-item class="pa-1" value="overview">
        <AgendaOverviewTab
          v-model:editing="editDescription"
          :agenda-item="agendaItem"
          :loading="loading"
        />
      </v-window-item>
      <v-window-item class="pa-1" value="documents">
        <v-row>
          <v-col cols="12" lg="8">
            <v-progress-circular v-if="loading" indeterminate class="my-2" />
            <TextDocuments />
          </v-col>
        </v-row>
      </v-window-item>
      <v-window-item class="pa-1" value="proposals">
        <AgendaContentTab :agenda-item="agendaItem" :loading="loading" />
      </v-window-item>
      <v-window-item class="pa-1" value="polls">
        <AgendaPollsTab :agenda-id="agendaId" />
      </v-window-item>
    </v-window>
  </template>
</template>
