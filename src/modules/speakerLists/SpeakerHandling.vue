<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogQuery } from '@/utils'
import { openModal } from '@/utils/modal'
import { MenuItem, ThemeColor } from '@/utils/types'
import ButtonWithDropdown from '@/components/ButtonWithDropdown.vue'
import Dropdown from '@/components/Dropdown.vue'
import DropdownMenu from '@/components/DropdownMenu.vue'
import useErrorHandler from '@/composables/useErrorHandler'
import usePermission from '@/composables/usePermission'

import useAgendaId from '../agendas/useAgendaId'
import useAgendaItem from '../agendas/useAgendaItem'
import useMeeting from '../meetings/useMeeting'
import useMeetingId from '../meetings/useMeetingId'
import useRoomStore from '../rooms/useRoomStore'

import {
  canChangeSpeakerList,
  canDeleteSpeakerList,
  hasActiveSpeaker
} from './rules'
import { speakerListType } from './contentTypes'
import useSpeakerLists from './useSpeakerLists'
import useSpeakerSystem from './useSpeakerSystem'
import type { SpeakerList, SpeakerListAddMessage } from './types'
import SpeakerListControls from './SpeakerListControls.vue'
import SpeakerListHistory from './SpeakerListHistory.vue'
import SpeakerListTitleModal from './SpeakerListTitleModal.vue'
import useSpeakerStore from './useSpeakerStore'
import useRoom from '../rooms/useRoom'
import useRoomId from '../rooms/useRoomId'

const props = withDefaults(
  defineProps<{
    keyBindings?: 'all' | 'startStop'
    room: number
  }>(),
  {
    keyBindings: 'all'
  }
)

const { t } = useI18n()

const meetingId = useMeetingId()
const { meetingRoute } = useMeeting(meetingId)
const { filterRooms } = useRoomStore()
const roomId = useRoomId()
const { meetingRoom, handleSpeaker } = useRoom(roomId)
const { listApi, getSpeakerLists } = useSpeakerStore()
const { getUniqueListTitle } = useSpeakerLists(meetingId)
const agendaId = useAgendaId()
const { agendaItem } = useAgendaItem(agendaId)

const {
  canManageSystem,
  speakerSystem,
  speakerLists,
  systemActiveList,
  setActiveList
} = useSpeakerSystem(
  () => props.room,
  agendaId
)

const currentList = computed<SpeakerList | undefined>(() => {
  if (systemActiveList.value?.agenda_item !== agendaId.value) return
  return systemActiveList.value
})
const { handled, handler } = useErrorHandler({ target: 'dialog' })
usePermission(canManageSystem, { to: meetingRoute.value })

const nextSpeakerListName = computed(() =>
  agendaItem.value ? getUniqueListTitle(agendaItem.value.title) : ''
)

async function addSpeakerList(data: { title: string }) {
  if (!agendaItem.value)
    throw new Error("No agenda item; can't add speaker list")
  if (!speakerSystem.value)
    throw new Error("No speaker system; can't add speaker list")
  const listData: SpeakerListAddMessage = {
    speaker_system: speakerSystem.value.pk,
    agenda_item: agendaItem.value.pk,
    ...data
  }
  await speakerListType.api.add(listData)
}

const setIsOpen = handler((list: number, is_open: boolean) =>
  speakerListType.api.patch(list, { is_open })
)

const shuffleList = handler((list: number) => listApi.shuffle(list))

async function confirmShuffle(list: SpeakerList) {
  if (await dialogQuery(t('speaker.shuffleListConfirm')))
    await shuffleList(list.pk)
}

function addNamedSpeakerList() {
  const close = openModal({
    component: SpeakerListTitleModal,
    props: {
      handler: addSpeakerList,
      title: nextSpeakerListName.value,
      onDone: () => close()
    },
    title: t('speaker.newList')
  })
}

function editSpeakerList(list: SpeakerList) {
  const close = openModal({
    component: SpeakerListTitleModal,
    props: {
      handler: ({ title }) => speakerListType.api.patch(list.pk, { title }),
      title: list.title,
      onDone: () => close()
    },
    title: t('speaker.editList')
  })
}

const addNextSpeakerList = handler(() =>
  addSpeakerList({ title: nextSpeakerListName.value })
)

async function deleteList(list: SpeakerList) {
  if (
    await dialogQuery({
      title: t('speaker.confirmListDeletion'),
      theme: ThemeColor.Warning
    })
  )
    await handled(() => speakerListType.api.delete(list.pk))
}

function getListMenu(list: SpeakerList): MenuItem[] {
  if (canDeleteSpeakerList(list)) {
    return [
      {
        title: t('content.delete'),
        prependIcon: 'mdi-delete',
        async onClick() {
          await deleteList(list)
        },
        color: ThemeColor.Warning
      }
    ]
  }
  return []
}

async function setActive(list: SpeakerList, active = true) {
  if (!speakerSystem.value)
    throw new Error("No speaker system; can't set active speaker list")
  const { pk: systemPk } = speakerSystem.value
  const speakerActive = hasActiveSpeaker(speakerSystem.value)
  if (
    speakerActive &&
    !(await dialogQuery({
      title: t('speaker.confirmStopActiveSpeaker', {
        ...systemActiveList.value
      }),
      theme: ThemeColor.Warning
    }))
  )
    return
  await handled(() =>
    setActiveList(systemPk, active ? list.pk : null, speakerActive)
  )
}

// Warn if there are other rooms with speaker lists
const otherRoomsWithLists = computed(() => {
  const rooms = new Set(
    getSpeakerLists(
      (sl) =>
        sl.room !== props.room &&
        sl.agenda_item === agendaId.value &&
        sl.is_open
    ).map((sl) => sl.room)
  )
  return filterRooms((room) => rooms.has(room.pk))
})
</script>

<template>
  <div v-if="speakerSystem">
    <v-alert
      v-if="!meetingRoom?.send_sls"
      class="mb-6"
      :border="true"
      type="info"
      :title="$t('room.displaySpeakers')"
      :text="$t('room.displaySpeakersDescription')"
    >
      <template #append>
        <v-btn
          @click="handleSpeaker({ send_sls: true })"
          prepend-icon="mdi-bullhorn"
          :text="$t('room.displaySpeakers')"
        />
      </template>
    </v-alert>
    <div class="speaker-cq-root">
      <div class="speaker-body ga-6 d-flex">
        <div class="speaker-sidebar">
          <div class="d-flex ga-1 mb-3">
            <h2 class="flex-grow-1">
              {{ $t('speaker.listChoices') }}
            </h2>
            <v-menu v-if="otherRoomsWithLists.length">
              <template #activator="{ props }">
                <v-btn
                  color="warning"
                  icon="mdi-alert"
                  variant="tonal"
                  v-bind="props"
                />
              </template>
              <v-card
                :title="
                  $t('room.otherRoomsSpeakerlists', otherRoomsWithLists.length)
                "
              >
                <v-list>
                  <v-list-item
                    v-for="room in otherRoomsWithLists"
                    :key="room.pk"
                    prepend-icon="mdi-lectern"
                    :title="room.title"
                    :to="{
                      name: 'room:broadcast',
                      params: {
                        aid: agendaId,
                        id: meetingId,
                        roomId: room.pk,
                        tab: 'discussion'
                      }
                    }"
                  />
                </v-list>
              </v-card>
            </v-menu>
            <ButtonWithDropdown
              color="primary"
              :disabled="!canManageSystem"
              :menu-label="$t('speaker.addQuick')"
              prepend-icon="mdi-plus"
              size="small"
              :text="$t('speaker.newList')"
              variant="flat"
              @click="addNextSpeakerList"
            >
              <v-list>
                <v-list-item
                  :title="$t('speaker.addWithName')"
                  @click="addNamedSpeakerList"
                />
              </v-list>
            </ButtonWithDropdown>
          </div>
          <v-sheet
            v-for="list in speakerLists"
            :key="list.pk"
            class="mb-4"
            elevation="4"
            rounded
          >
            <div class="pa-3">
              <div class="d-flex">
                <h3 class="flex-grow-1 flex-shrink-1">
                  {{ list.title }}
                  <small
                    :class="`text-${list.is_open ? 'primary' : 'warning'}`"
                    class="ml-2"
                  >
                    <v-icon
                      :icon="
                        list.is_open ? 'mdi-play-circle-outline' : 'mdi-lock'
                      "
                      size="small"
                    />
                    &nbsp;{{
                      list.is_open
                        ? $t('speaker.listWorkflow.open')
                        : $t('speaker.listWorkflow.closed')
                    }}
                  </small>
                </h3>
                <DropdownMenu :items="getListMenu(list)" class="mt-n3 mr-n3">
                  <template #top v-if="canManageSystem">
                    <v-list-item
                      prepend-icon="mdi-pencil"
                      :title="$t('edit')"
                      @click="editSpeakerList(list)"
                    />
                    <v-list-item
                      :disabled="!list.queue.length || !!list.current"
                      prepend-icon="mdi-shuffle-variant"
                      :title="$t('speaker.shuffleList')"
                      @click="confirmShuffle(list)"
                    />
                  </template>
                </DropdownMenu>
              </div>
              <p>
                {{ $t('speaker.speakerCount', list.queue.length) }}
              </p>
            </div>
            <template v-if="canChangeSpeakerList">
              <v-divider />
              <div class="px-3 py-1">
                <v-btn
                  v-if="list.isActive"
                  @click="setActive(list, false)"
                  :text="$t('speaker.deactivateList')"
                  variant="text"
                  class="mr-1"
                />
                <v-btn
                  v-else
                  @click="setActive(list)"
                  :text="$t('speaker.activateList')"
                  variant="text"
                  class="mr-1"
                />
                <v-btn
                  v-if="list.is_open"
                  @click="setIsOpen(list.pk, false)"
                  :text="$t('speaker.closeList')"
                  class="mr-1"
                  variant="text"
                />
                <v-btn
                  v-else
                  @click="setIsOpen(list.pk, true)"
                  :text="$t('speaker.openList')"
                  class="mr-1"
                  variant="text"
                />
              </div>
            </template>
            <div
              v-if="list.isActive"
              class="bg-success-lighten-4 rounded-b px-3 py-1"
            >
              <v-icon icon="mdi-television-play" color="success" class="mr-2" />
              {{ $t('speaker.listActive') }}
            </div>
          </v-sheet>
          <div v-if="currentList" class="mt-4 speaker-history-wide">
            <h2>
              {{ $t('speaker.history') }}
            </h2>
            <SpeakerListHistory :expand-at="3" :list="currentList" />
          </div>
        </div>
        <div class="flex-grow-1">
          <SpeakerListControls
            v-if="currentList"
            :key-bindings="keyBindings"
            :list-id="currentList.pk"
            :meeting-id="meetingId"
          />
          <Dropdown
            v-if="currentList"
            class="speaker-history-thin mt-12"
            :title="$t('speaker.history')"
          >
            <SpeakerListHistory :list="currentList" />
          </Dropdown>
        </div>
      </div>
    </div>
  </div>
  <div v-else>
    <v-card
      prepend-icon="mdi-lectern"
      :text="$t('plenary.noSpeakerListsDescription')"
      :title="$t('plenary.noSpeakerListsTitle')"
      color="info"
    >
      <template #actions>
        <v-btn
          prepend-icon="mdi-gavel"
          :text="$t('plenary.proposalsAndDecisions')"
          :to="{ params: { tab: 'decisions' } }"
        />
        <v-btn
          prepend-icon="mdi-cog"
          :text="$t('room.settings')"
          :to="{
            name: 'controlPanel',
            params: { ...meetingRoute.params, panel: 'rooms' }
          }"
        />
      </template>
    </v-card>
  </div>
</template>

<style lang="sass" scoped>
div.speaker-lists
  .v-card
    overflow: visible
    z-index: unset

ol.speaker-queue
  margin-left: 1.2em
  li
    &.self
      font-weight: 700

.speaker-cq-root
  container-type: inline-size

.speaker-body
  display: flex
  flex-direction: column

.speaker-sidebar
  width: 100%

.speaker-history-wide
  display: none

@container (min-width: 700px)
  .speaker-body
    flex-direction: row

  .speaker-history-thin
    display: none

  .speaker-history-wide
    display: block

  .speaker-sidebar
    order: 1
    width: 33.3333%
    min-width: 320px
    flex-shrink: 0
</style>
