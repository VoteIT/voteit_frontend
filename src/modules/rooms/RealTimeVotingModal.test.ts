import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, expect, test, vi } from 'vitest'
import { computed, nextTick, type Ref } from 'vue'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import { type Poll, PollState } from '../polls/types'
import RealTimeVotingModal from './RealTimeVotingModal.vue'

const polls = [1, 2, 3].map(
  (pk) =>
    ({
      pk,
      meeting: 1,
      proposals: [],
      started: `2026-01-0${pk}`,
      state: PollState.Ongoing,
      title: `Poll ${pk}`
    }) as unknown as Poll
)

const { canVote } = vi.hoisted(() => ({
  canVote: ({ pk }: { pk: number }) => pk !== 2 // Not in the register of poll 2
}))
vi.mock('../polls/rules', () => ({ canVote }))
vi.mock('../meetings/useMeetingId', () => ({
  default: () => computed(() => 1)
}))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({
    filterPolls: (predicate: (poll: Poll) => boolean) =>
      polls.filter(predicate),
    getUserVote: ({ pk }: Poll) => (pk === 3 ? { pk: 1 } : undefined)
  })
}))
vi.mock('../polls/usePoll', () => ({
  default: (pk: Ref<number>) => {
    const poll = computed(() => polls.find((p) => p.pk === pk.value)!)
    return {
      canVote: computed(() => canVote(poll.value)),
      isOngoing: computed(() => true),
      nextUnvoted: computed(() => undefined),
      poll,
      pollMethodName: computed(() => 'Method'),
      pollStatus: computed(() => undefined),
      proposals: computed(() => []),
      resultComponent: computed(() => undefined),
      userVote: computed(() => undefined),
      voteCount: computed(() => ({}))
    }
  }
}))
vi.mock('../polls/registry', () => ({
  pollPlugins: { getName: () => 'Method' }
}))
vi.mock('../polls/contentTypes', () => ({
  pollType: { sm: { getState: () => ({ translate: () => 'Ongoing' }) } }
}))
const { Empty } = vi.hoisted(() => ({ Empty: { render: () => null } }))
vi.mock('@/components/WorkflowState.vue', () => ({ default: Empty }))
vi.mock('../polls/PollBallot.vue', () => ({ default: Empty }))
vi.mock('../polls/PollProgress.vue', () => ({ default: Empty }))

// Missing in happy-dom, but used by v-dialog
vi.stubGlobal('visualViewport', new EventTarget())

enableAutoUnmount(afterEach)

test.each([1, 2])(
  'each poll shows whether it is voted in, with poll %i selected',
  async (openPoll) => {
    mount(RealTimeVotingModal, {
      attachTo: document.body,
      props: { openPoll },
      global: { plugins: [vuetify, i18n] }
    })
    await nextTick()
    const items = [...document.querySelectorAll('#selection .cursor-pointer')]
    expect(items.map((el) => el.lastElementChild!.textContent!.trim())).toEqual(
      ['You have not voted', 'Ongoing', 'You have voted']
    )
  }
)
