<script lang="ts" setup>
import { DATETIME_SHORT, formatDate } from '@/utils/dates'
import { computed, ref, shallowRef, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { MenuItem, ThemeColor } from '@/utils/types'
import { dialogQuery, slugify } from '@/utils'
import DefaultDialog from '@/components/DefaultDialog.vue'
import Dropdown from '@/components/Dropdown.vue'
import DropdownMenu from '@/components/DropdownMenu.vue'
import ProgressBar from '@/components/ProgressBar.vue'
import WorkflowState from '@/components/WorkflowState.vue'
import useChannel from '@/socket/useChannel'
import useErrorHandler from '@/composables/useErrorHandler'

import { agendaItemChannel } from '../agendas/contentTypes'
import useAgendaStore from '../agendas/useAgendaStore'
import { getAgendaItemRoute } from '../agendas/utils'
import useMeetingTitle from '../meetings/useMeetingTitle'
import useMeetingId from '../meetings/useMeetingId'
import useMeeting from '../meetings/useMeeting'
import ProposalCard from '../proposals/ProposalCard.vue'
import { proposalButtonPlugins } from '../proposals/registry'
import useProposalOrdering from '../proposals/useProposalOrdering'

import usePoll from './usePoll'
import { pollType } from './contentTypes'
import EditPollForm from './EditPollForm.vue'
import PollBallot from './PollBallot.vue'
import WithheldResult from './WithheldResult.vue'
import { PollState } from './types'

const props = defineProps<{
  pollId: number
}>()

const { t } = useI18n()
const { handled } = useErrorHandler({ target: 'dialog' })
const router = useRouter()
const pollId = toRef(props, 'pollId')
const {
  approved,
  denied,
  electoralRegister,
  erMethod,
  poll,
  proposals,
  isFinished,
  isPrivateOrUpcoming,
  isOngoing,
  isPollVoter,
  isWithheld,
  pollMethodName,
  userVote,
  userVoteCleared,
  canChange,
  canChangeState,
  canDelete,
  canVote,
  resultComponent,
  nextUnvoted,
  pollPlugin,
  voteCount
} = usePoll(pollId)
const meetingId = useMeetingId()
const { meeting } = useMeeting(meetingId)
const { getAgendaItem } = useAgendaStore()
const agendaItem = computed(
  () => poll.value && getAgendaItem(poll.value.agenda_item)
)
const { proposalOrderingTitle } = useProposalOrdering(
  t,
  computed(() => poll.value?.p_ord)
)

const subscribeAgendaItem = computed(() => {
  // Only if a component requires, i.e. proposal reaction buttons
  if (
    !meeting.value ||
    !proposalButtonPlugins.getActivePlugins(meeting.value).length
  )
    return
  return poll.value?.agenda_item
})
useChannel(agendaItemChannel, subscribeAgendaItem)
useMeetingTitle(
  meetingId,
  computed(() => poll.value?.title ?? t('poll.poll', 2))
)

const votingComplete = ref(!!userVote.value) // Set to false to allow changing vote
watch(userVote, (value) => {
  // Reset voting values if user vote is updated.
  votingComplete.value = !!value
})

async function deletePoll() {
  if (!canDelete.value || !poll.value) return
  // Captured up front: this is the poll the user is asked to confirm, and
  // `poll` may have changed by the time the dialog resolves.
  const { pk } = poll.value
  if (
    !(await dialogQuery({
      title: t('poll.confirmDeleteQuery'),
      theme: ThemeColor.Warning
    }))
  )
    return
  await handled(async () => {
    await pollType.api.delete(pk)
    router.push({
      name: 'polls',
      params: { id: meetingId.value }
    })
  })
}

const editing = shallowRef(false)

const menuItems = computed<MenuItem[]>(() => {
  const items: MenuItem[] = []
  if (canChange.value && pollPlugin.value)
    items.push({
      title: t('edit'),
      prependIcon: 'mdi-pencil',
      onClick: async () => {
        editing.value = true
      }
    })
  if (canDelete.value)
    items.push({
      title: t('content.delete'),
      prependIcon: 'mdi-delete',
      color: ThemeColor.Warning,
      onClick: deletePoll
    })
  return items
})

const buttons = computed(() => {
  const btns: { props: object; title: string }[] = [
    {
      props: {
        color: ThemeColor.Primary,
        to: { name: 'polls' },
        prependIcon: 'mdi-chevron-double-left'
      },
      title: t('poll.all')
    }
  ]
  if (votingComplete.value && canVote.value) {
    btns.push({
      props: {
        color: ThemeColor.Secondary,
        onClick: () => {
          votingComplete.value = false
        },
        prependIcon: 'mdi-vote'
      },
      title: t('poll.viewAndChangeVote')
    })
  }
  if (nextUnvoted.value) {
    btns.push({
      props: {
        color: ThemeColor.Primary,
        to: {
          name: 'poll',
          params: {
            pid: nextUnvoted.value.pk,
            pslug: slugify(nextUnvoted.value.title)
          }
        },
        prependIcon: 'mdi-star'
      },
      title: t('poll.nextUnvoted', { ...nextUnvoted.value })
    })
  }
  return btns
})

const erPreliminary = computed(() => poll.value?.state === PollState.Upcoming)
</script>

<template>
  <v-row v-if="poll">
    <v-col offset-lg="2" lg="8">
      <header>
        <header class="d-flex">
          <div class="flex-grow-1">
            <span v-if="isOngoing && !canVote" class="header-tag">
              {{ $t('poll.cantVote') }}
            </span>
            <WorkflowState
              :admin="canChangeState"
              :contentType="pollType"
              :object="poll"
            />
            <h1>{{ poll.title }}</h1>
            <p class="text-secondary">
              {{
                $t('poll.pollDescription', {
                  method: pollMethodName,
                  count: poll.proposals.length
                })
              }}
            </p>
            <p v-if="agendaItem">
              {{ $t('agenda.item') }}:
              <router-link :to="getAgendaItemRoute(agendaItem, meeting)">
                {{ agendaItem.title }}
              </router-link>
            </p>
            <p v-if="electoralRegister">
              <v-tooltip>
                <template #activator="{ props }">
                  <span v-bind="props">
                    {{
                      erPreliminary
                        ? $t('electoralRegister.preliminary')
                        : $t('electoralRegister.electoralRegister')
                    }}:
                    <router-link
                      :to="{
                        name: 'electoralRegisters',
                        query: { er: electoralRegister.pk }
                      }"
                    >
                      {{
                        formatDate(electoralRegister.created, DATETIME_SHORT)
                      }}
                    </router-link>
                  </span>
                </template>
                <span>
                  {{ erMethod?.title }}
                  (ID: {{ electoralRegister.pk }})
                </span>
              </v-tooltip>
            </p>
          </div>
          <DropdownMenu :items="menuItems" />
          <DefaultDialog v-model="editing" :title="$t('poll.edit')">
            <template v-slot="{ close }">
              <EditPollForm :poll="poll" @done="close" />
            </template>
          </DefaultDialog>
        </header>
        <div v-if="poll.body" v-html="poll.body"></div>
        <v-alert
          v-if="isOngoing && votingComplete"
          class="my-6"
          :text="$t('poll.voteAddedInfo')"
          type="success"
        />
      </header>
      <div v-if="isWithheld" id="poll-results" class="my-6">
        <ProgressBar
          class="my-4"
          :text="voteCount.text"
          :value="voteCount.voted"
          :total="voteCount.total"
        />
        <WithheldResult :pollId="pollId" />
      </div>
      <div v-if="isFinished" id="poll-results" class="my-6">
        <ProgressBar
          class="my-4"
          :text="voteCount.text"
          :value="voteCount.voted"
          :total="voteCount.total"
        />
        <h3>
          {{ $t('poll.result.method', { method: pollMethodName }) }}
        </h3>
        <component
          v-if="resultComponent"
          :is="resultComponent"
          :result="poll.result"
          :abstainCount="poll.abstain_count"
          :proposals="poll.proposals"
          class="mb-8"
        />
        <div v-else class="mt-4">
          <h2>
            {{ $t('poll.numApproved', approved.length) }}
          </h2>
          <ProposalCard
            v-for="proposal in approved"
            :key="proposal.pk"
            class="my-3"
            readOnly
            :p="proposal"
          />
          <Dropdown :title="$t('poll.numDenied', approved.length)">
            <ProposalCard
              v-for="proposal in denied"
              :key="proposal.pk"
              class="my-3"
              readOnly
              :p="proposal"
            />
          </Dropdown>
        </div>
      </div>
      <div v-else-if="isPrivateOrUpcoming">
        <v-divider class="my-3" />
        <h2>
          {{ $t('poll.ballot') }}
        </h2>
        <p class="text-secondary mb-4">
          {{ $t('proposal.ordering') }}: {{ proposalOrderingTitle }}
        </p>
        <PollBallot
          disabled
          :key="poll.pk"
          :poll="poll"
          :proposals="proposals"
        />
      </div>
      <PollBallot
        v-else-if="isOngoing && !votingComplete"
        :key="poll.pk"
        :disabled="!canVote"
        :poll="poll"
        :proposals="proposals"
        :initialVote="userVote?.vote ?? undefined"
        @votingComplete="votingComplete = true"
      />
      <div class="mt-6">
        <v-btn
          v-for="{ props, title } in buttons"
          :key="title"
          class="mr-1 mb-1"
          :text="title"
          v-bind="props"
        />
        <DefaultDialog
          v-if="isFinished && isPollVoter"
          :title="$t('poll.yourVote')"
        >
          <template #activator="{ props }">
            <v-btn
              color="secondary mb-1"
              :disabled="userVoteCleared"
              prepend-icon="mdi-vote"
              :text="$t('poll.showVote')"
              v-bind="props"
            />
            <span v-if="userVoteCleared" class="ml-2 text-secondary">
              <v-icon icon="mdi-information-outline" size="small" />
              {{ $t('poll.voteCleared') }}
            </span>
          </template>
          <template v-slot="{ close }">
            <p v-if="!userVote">
              {{ $t('poll.didNotVote') }}
            </p>
            <p v-else-if="userVote.abstain">
              {{ $t('poll.abstained') }}
            </p>
            <!-- Not abstaining, so cleared -->
            <p v-else-if="!userVote.vote">
              {{ $t('poll.voteCleared') }}
            </p>
            <PollBallot
              v-else
              disabled
              :poll="poll"
              :proposals="proposals"
              :initialVote="userVote.vote"
            />
            <v-spacer />
            <div class="text-right">
              <v-btn color="primary" :text="$t('close')" @click="close" />
            </div>
          </template>
        </DefaultDialog>
      </div>
    </v-col>
  </v-row>
</template>

<style lang="sass">
header .header-tag
  margin-right: 1em
  font-size: 9pt
  font-weight: 500
  text-transform: uppercase
  letter-spacing: .03em
  padding: 0 .6em
  color: rgb(var(--v-theme-warning))
  border: 2px solid rgba(var(--v-theme-warning), .6)
  border-radius: 4px
  white-space: nowrap

#poll-results
  .proposals
    display: flex
    margin: -10px
    flex-flow: wrap
    > *
      margin: 10px
      flex: 0 1 calc(50% - 20px)
</style>
