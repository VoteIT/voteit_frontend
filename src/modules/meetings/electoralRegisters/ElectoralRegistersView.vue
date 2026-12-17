<script lang="ts" setup>
import { imap, partition, sorted, sum } from 'itertools'
import { DATETIME_SHORT, formatDate } from '@/utils/dates'
import {
  computed,
  nextTick,
  reactive,
  ref,
  shallowRef,
  toRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { slugify } from '@/utils'
import { cols } from '@/utils/defaults'
import { getApiLink } from '@/utils/restApi'
import DefaultDialog from '@/components/DefaultDialog.vue'
import UserList from '@/components/UserList.vue'
import useErrorHandler from '@/composables/useErrorHandler'
import usePollStore from '@/modules/polls/usePollStore'
import { pollPlugins } from '@/modules/polls/registry'
import { Poll, PollState } from '@/modules/polls/types'

import useMeeting from '../useMeeting'
import useMeetingTitle from '../useMeetingTitle'
import { MeetingRole } from '../types'
import { electoralRegisterType, meetingType } from '../contentTypes'
import MeetingToolbar from '../MeetingToolbar.vue'
import useElectoralRegisters from './useElectoralRegisters'
import useERStore from './useERStore'
import RegisterDiffDialog from './RegisterDiffDialog.vue'
import type { ElectoralRegister } from './types'
import { hasWeightedVotes } from './utils'

const props = defineProps<{
  meetingId: number
}>()

const { t } = useI18n()
const { getRoleUserIds } = meetingType.useContextRoles()
const meetingId = toRef(props, 'meetingId')
const { isModerator, isOngoingMeeting } = useMeeting(meetingId)
const {
  sortedRegisters,
  currentElectoralRegister,
  erMethod,
  erMethodWeighted,
  erMethodAllowsManual
} = useElectoralRegisters(meetingId)
const { getErMethod } = useERStore()
const { anyPoll, filterPolls } = usePollStore()

useMeetingTitle(meetingId, t('electoralRegister.plural'))

/**
 * The open register panel, initially from ?er=<pk> (e.g. linked from a poll).
 * Shared by all groups, so only one register is open at a time.
 */
const route = useRoute()
const openRegister = shallowRef<number>()
let scrollPending = false
watch(
  () => route.query.er,
  (er) => {
    const pk = Number(er)
    if (!pk) return
    openRegister.value = pk
    scrollPending = true
  },
  { immediate: true }
)
// Registers may arrive after mount, so scroll once the requested one is shown
watch(
  [openRegister, sortedRegisters],
  async () => {
    if (!scrollPending) return
    const pk = openRegister.value
    if (!sortedRegisters.value.some((er) => er.pk === pk)) return
    scrollPending = false
    await nextTick()
    document
      .getElementById(`er-${pk}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  },
  { immediate: true, flush: 'post' }
)

/**
 * Polls by the register they used, oldest first. Only polls visible to the user are in the store.
 */
const registerPolls = computed(() => {
  const result = new Map<number, Poll[]>()
  const polls = sorted(
    filterPolls((poll) => !!poll.electoral_register),
    (poll) => poll.pk
  )
  for (const poll of polls) {
    const register = poll.electoral_register!
    result.set(register, [...(result.get(register) ?? []), poll])
  }
  return result
})

// Long voter lists are collapsed until asked for
const VOTER_LIST_LIMIT = 20
const expandedVoterLists = reactive(new Set<number>())
function isVoterListCollapsed(register: number, voterCount: number) {
  return voterCount > VOTER_LIST_LIMIT && !expandedVoterLists.has(register)
}

/**
 * Compare an open register with another one of the meeting's.
 */
const compareOpen = shallowRef(false)
const compareRegisters = shallowRef<[ElectoralRegister, ElectoralRegister]>()
function getCompareItems(register: number) {
  return sortedRegisters.value
    .filter((er) => er.pk !== register)
    .map((er) => ({
      pk: er.pk,
      title: formatDate(er.created, DATETIME_SHORT),
      subtitle: t('electoralRegister.voterCount', er.weights.length)
    }))
}
function compareWith(register: number, other: number) {
  const a = sortedRegisters.value.find((er) => er.pk === register)
  const b = sortedRegisters.value.find((er) => er.pk === other)
  if (!a || !b) return
  compareRegisters.value = [a, b]
  compareOpen.value = true
}

function getDownloadUrl(register: number, type: 'csv' | 'json') {
  return getApiLink(`export-electoral-register/${register}/${type}/`)
}

const groups = computed(() => {
  const [ongoing, historic] = partition(sortedRegisters.value.slice(1), (er) =>
    anyPoll(
      (poll) =>
        poll.state === PollState.Ongoing && poll.electoral_register === er.pk
    )
  )
  return [
    {
      title: t('electoralRegister.latest'),
      registers: sortedRegisters.value.slice(0, 1)
    },
    {
      title: t('electoralRegister.active'),
      description: t('electoralRegister.activeDescription'),
      registers: ongoing
    },
    {
      title: t('electoralRegister.previous'),
      registers: historic
    }
  ]
})

function getInitialSelection() {
  return new Map(
    currentElectoralRegister.value?.weights
      .filter((w) => potentialVoters.value.includes(w.user))
      .map((w) => [w.user, w.weight])
  )
}

const decimalPlaces = ref(0) // Maybe TODO
const potentialVoters = computed(() =>
  getRoleUserIds(props.meetingId, MeetingRole.PotentialVoter)
)
const createSelection = reactive(getInitialSelection())
const selectedUsers = computed({
  get() {
    return [...createSelection.keys()]
  },
  set(values: number[]) {
    for (const pk of createSelection.keys()) {
      if (!values.includes(pk)) createSelection.delete(pk)
    }
    for (const pk of values) {
      if (!createSelection.has(pk)) createSelection.set(pk, 1)
    }
  }
})
const weightMultiplier = computed(() => {
  if (decimalPlaces.value === 0) return 1
  return 10 ** decimalPlaces.value
})
const toFractions = (weight: number) => weight / weightMultiplier.value
const toInteger = (weight: number) =>
  Math.round(weight * weightMultiplier.value)
const round = (weight: number | string) =>
  weight ? Number(Number(weight).toFixed(decimalPlaces.value)) : 1
const minWeight = computed(() => toFractions(1))

watch(decimalPlaces, () => {
  for (const [user, weight] of createSelection.entries()) {
    createSelection.set(user, round(weight))
  }
})

// Update create selection if current ER or potential voter list changes (usually when initially loaded)
function updateCreateSelection() {
  createSelection.clear()
  if (!currentElectoralRegister.value) return
  for (const { user, weight } of currentElectoralRegister.value.weights) {
    if (potentialVoters.value.includes(user))
      createSelection.set(user, toFractions(weight))
  }
}
watch(currentElectoralRegister, updateCreateSelection)
watch(potentialVoters, updateCreateSelection)

/**
 * The server's own messages, without field names. Errors here are rarely about
 * a field the user filled in - usually the meeting itself, e.g. its state.
 */
function getErrorText(errors: Record<string, string[] | undefined>) {
  return Object.values(errors).flat().join(' ') || undefined
}

// Registers can only be created in an ongoing meeting
const canCreateManually = computed(
  () =>
    !!(
      erMethodAllowsManual.value &&
      isModerator.value &&
      isOngoingMeeting.value
    )
)
const createErrors = useErrorHandler()
const createErrorText = computed(() =>
  getErrorText(createErrors.fieldErrors.value)
)

async function createRegister(close: () => void) {
  if (!erMethod.value) return
  const weights = [...createSelection.entries()].map(([user, weight]) => ({
    user,
    weight: toInteger(weight)
  }))
  createErrors.clearErrors()
  try {
    await electoralRegisterType.api.listAction('manual-create', {
      meeting: props.meetingId,
      weights
    })
    close()
  } catch (e) {
    createErrors.handleRestError(e)
  }
}

function openCreateDialog() {
  createErrors.clearErrors()
  meetingType.fetchRoles(props.meetingId)
}

// Trigger ER creation for some ER methods (w allow_trigger)
const canTriggerERCreation = computed(
  () =>
    !!(
      isModerator.value &&
      erMethod.value?.allow_trigger &&
      isOngoingMeeting.value
    )
)

// Tell moderators why the buttons to create registers are missing
const showOngoingRequired = computed(
  () =>
    !!(
      isModerator.value &&
      !isOngoingMeeting.value &&
      (erMethod.value?.allow_trigger || erMethodAllowsManual.value)
    )
)

const erTriggerResult = ref<'waiting' | 'created' | 'up2date' | 'failed'>(
  'waiting'
)
const triggerErrors = useErrorHandler()
const triggerErrorText = computed(() =>
  getErrorText(triggerErrors.fieldErrors.value)
)
async function triggerERCreation() {
  if (!canTriggerERCreation.value) throw new Error('ER creation not allowed')
  erTriggerResult.value = 'waiting'
  triggerErrors.clearErrors()
  try {
    await electoralRegisterType.api.listAction(
      'trigger-create',
      { meeting: meetingId.value },
      {
        // 201 means a register was created, any other 2xx that it was already
        // up to date. Failures stay with the catch below — this hook also runs
        // for error responses, and not at all when there is no response.
        onResponse({ ok, status }) {
          if (ok) erTriggerResult.value = status === 201 ? 'created' : 'up2date'
        }
      }
    )
  } catch (e) {
    triggerErrors.handleRestError(e)
    erTriggerResult.value = 'failed'
  }
}
const erTriggerResultText = computed(() => {
  switch (erTriggerResult.value) {
    case 'created':
      return t('electoralRegister.created')
    case 'failed':
      return t('electoralRegister.failed')
    case 'up2date':
      return t('electoralRegister.upToDate')
  }
  return undefined
})
const currentERText = computed(() => {
  if (!currentElectoralRegister.value || erTriggerResult.value === 'failed')
    return
  const { weights } = currentElectoralRegister.value
  return hasWeightedVotes(currentElectoralRegister.value)
    ? t('electoralRegister.weightedVoterCount', {
        count: weights.length,
        total: sum(imap(weights, (w) => w.weight))
      })
    : t('electoralRegister.voterCount', weights.length)
})
</script>

<template>
  <MeetingToolbar :title="$t('electoralRegister.plural')">
    <DefaultDialog
      v-if="canTriggerERCreation"
      :title="$t('electoralRegister.establish')"
      @open="triggerERCreation"
    >
      <template #activator="{ props }">
        <v-btn
          color="primary"
          prepend-icon="mdi-star-check"
          :text="$t('electoralRegister.establish')"
          v-bind="props"
        />
      </template>
      <template #default="{ close }">
        <div class="text-center py-4" v-if="erTriggerResult === 'waiting'">
          <v-progress-circular color="primary" indeterminate />
        </div>
        <v-alert
          v-else
          class="mb-2"
          :icon="erTriggerResult === 'failed' ? undefined : 'mdi-vote'"
          :type="erTriggerResult === 'failed' ? 'warning' : undefined"
          :title="erTriggerResultText"
          :text="
            erTriggerResult === 'failed' ? triggerErrorText : currentERText
          "
        />
        <div class="text-right">
          <v-btn
            color="primary"
            :disabled="erTriggerResult === 'waiting'"
            prepend-icon="mdi-close"
            :text="$t('close')"
            @click="close"
          />
        </div>
      </template>
    </DefaultDialog>
    <DefaultDialog
      v-if="canCreateManually"
      :title="$t('electoralRegister.createManual')"
      @open="openCreateDialog"
    >
      <template #activator="{ props }">
        <v-btn
          prepend-icon="mdi-book-open-variant"
          :text="$t('electoralRegister.createManual')"
          v-bind="props"
        />
      </template>
      <template #default="{ close }">
        <v-alert
          type="info"
          class="my-2"
          :text="$t('electoralRegister.createHelp')"
        />
        <div>
          <!-- <v-text-field v-if="setVoteWeight" type="number" min="0" max="6" v-model="decimalPlaces" label="Antal decimaler" /> -->
          <v-chip :text="$t('selectedCount', createSelection.size)" />
        </div>
        <UserList
          multiple
          :userIds="potentialVoters"
          v-model="selectedUsers"
          density="default"
          class="mb-4"
        >
          <template #appendItem="{ user, isSelected }">
            <div v-if="isSelected">
              <v-text-field
                v-if="erMethodWeighted"
                class="er-weight"
                density="compact"
                hide-details
                :label="$t('electoralRegister.weight')"
                required
                :min="minWeight"
                :model-value="createSelection.get(user)"
                :step="minWeight"
                type="number"
                variant="solo"
                @click.stop
                @keydown.stop
                @update:modelValue="createSelection.set(user, round($event))"
              />
              <v-icon v-else>mdi-check-circle</v-icon>
            </div>
          </template>
        </UserList>
        <v-alert
          v-if="createErrorText"
          class="mb-4"
          type="warning"
          :text="createErrorText"
        />
        <div class="text-right">
          <v-btn :text="$t('cancel')" variant="text" @click="close" />
          <v-btn
            color="primary"
            :disabled="createSelection.size === 0"
            prepend-icon="mdi-account-plus"
            :text="$t('create')"
            @click="createRegister(close)"
          />
        </div>
      </template>
    </DefaultDialog>
  </MeetingToolbar>
  <v-row>
    <v-col v-bind="cols.default">
      <v-alert
        v-if="showOngoingRequired"
        class="mt-6"
        type="info"
        :text="$t('electoralRegister.createRequiresOngoing')"
      />
      <template
        v-for="{ description, title, registers } in groups"
        :key="title"
      >
        <h2 class="mt-6">
          {{ title }}
        </h2>
        <p v-if="description" class="text-secondary">
          {{ description }}
        </p>
        <p v-if="!registers.length" class="text-secondary my-4">
          <em>
            {{ $t('electoralRegister.none') }}
          </em>
        </p>
        <v-expansion-panels v-model="openRegister" class="mt-3">
          <v-expansion-panel
            v-for="{
              pk,
              created,
              hasWeightedVotes,
              weights,
              source
            } in registers"
            :id="`er-${pk}`"
            :key="pk"
            :value="pk"
          >
            <v-expansion-panel-title class="d-flex">
              <span class="text-left mr-2" style="min-width: 92px">
                {{ $t('electoralRegister.voterCount', weights.length) }}
              </span>
              <small class="text-secondary flex-grow-1">
                <span v-if="source" class="d-none d-sm-inline">
                  {{ getErMethod(source)?.title || source }},
                </span>
                {{ formatDate(created, DATETIME_SHORT) }}
              </small>
            </v-expansion-panel-title>
            <v-expansion-panel-text>
              <div v-if="registerPolls.has(pk)" class="mb-2">
                <v-list density="compact">
                  <v-list-subheader
                    :title="$t('electoralRegister.usedInPolls')"
                  />
                  <v-list-item
                    v-for="poll in registerPolls.get(pk)"
                    :key="poll.pk"
                    prepend-icon="mdi-vote"
                    :subtitle="pollPlugins.getName(poll.method_name, t)"
                    :title="poll.title"
                    :to="{
                      name: 'poll',
                      params: { pid: poll.pk, pslug: slugify(poll.title) }
                    }"
                  />
                </v-list>
              </div>
              <p v-if="!weights.length" class="pt-2 text-center">
                <em> - {{ $t('electoralRegister.empty') }} - </em>
              </p>
              <div
                v-if="
                  sortedRegisters.length > 1 ||
                  (weights.length &&
                    (isModerator || weights.length > VOTER_LIST_LIMIT))
                "
                class="d-flex flex-wrap ga-1"
              >
                <template v-if="weights.length > VOTER_LIST_LIMIT">
                  <v-btn
                    v-if="isVoterListCollapsed(pk, weights.length)"
                    prepend-icon="mdi-account-multiple"
                    :text="
                      $t('electoralRegister.showVoters', {
                        count: weights.length
                      })
                    "
                    variant="tonal"
                    @click="expandedVoterLists.add(pk)"
                  />
                  <v-btn
                    v-else
                    prepend-icon="mdi-account-multiple-remove"
                    :text="$t('electoralRegister.hideVoters')"
                    variant="tonal"
                    @click="expandedVoterLists.delete(pk)"
                  />
                </template>
                <v-spacer />
                <v-menu v-if="sortedRegisters.length > 1">
                  <template #activator="{ props }">
                    <v-btn
                      append-icon="mdi-menu-down"
                      :text="$t('electoralRegister.compareMenu')"
                      variant="tonal"
                      v-bind="props"
                    />
                  </template>
                  <v-list>
                    <v-list-item
                      v-for="item in getCompareItems(pk)"
                      :key="item.pk"
                      :subtitle="item.subtitle"
                      :title="item.title"
                      @click="compareWith(pk, item.pk)"
                    />
                  </v-list>
                </v-menu>
                <v-menu v-if="isModerator && weights.length">
                  <template #activator="{ props }">
                    <v-btn
                      color="primary"
                      append-icon="mdi-menu-down"
                      :text="$t('download')"
                      variant="tonal"
                      v-bind="props"
                    />
                  </template>
                  <v-list>
                    <v-list-item
                      :href="getDownloadUrl(pk, 'csv')"
                      prepend-icon="mdi-file-download"
                      :title="`${t(
                        'electoralRegister.electoralRegister'
                      )} (CSV)`"
                    />
                    <v-list-item
                      :href="getDownloadUrl(pk, 'json')"
                      prepend-icon="mdi-file-download"
                      :title="`${t(
                        'electoralRegister.electoralRegister'
                      )} (JSON)`"
                    />
                  </v-list>
                </v-menu>
              </div>
              <v-expand-transition>
                <UserList
                  v-if="
                    weights.length && !isVoterListCollapsed(pk, weights.length)
                  "
                  :userIds="weights.map((v) => v.user)"
                >
                  <template #appendItem="{ user }" v-if="hasWeightedVotes">
                    <v-chip>
                      {{ $t('electoralRegister.weight') }}:
                      {{ weights.find((w) => w.user === user)?.weight }}
                    </v-chip>
                  </template>
                </UserList>
              </v-expand-transition>
            </v-expansion-panel-text>
          </v-expansion-panel>
        </v-expansion-panels>
      </template>
    </v-col>
  </v-row>
  <RegisterDiffDialog v-model="compareOpen" :registers="compareRegisters" />
</template>

<style scoped lang="sass">
.er-weight
  min-width: 80px
</style>
