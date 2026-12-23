import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { computed, shallowRef } from 'vue'
import { VListItem } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import Plenary from './Plenary.vue'

const { handleBroadcast, openModal } = vi.hoisted(() => ({
  handleBroadcast: vi.fn(),
  openModal: vi.fn()
}))
const isBroadcasting = shallowRef(false)

vi.mock('@/utils/modal', () => ({ openModal }))
vi.mock('../agendas/useAgendaItem', () => ({
  default: () => ({ meetingAndAiOngoing: computed(() => true) })
}))
vi.mock('../meetings/useMeeting', () => ({
  default: () => ({ isModerator: computed(() => true) })
}))
vi.mock('../meetings/useMeetingTitle', () => ({ default: vi.fn() }))
vi.mock('../polls/contentTypes', () => ({
  pollType: { sm: { getPriorityStates: () => [] } }
}))
vi.mock('../polls/registry', () => ({
  pollPlugins: { getActivePlugins: () => [{ id: 'irv', proposalsMin: 1 }] }
}))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({
    getAiPolls: () => [],
    getPollMethod: (id: string) => ({ id, proposalsMin: 1 })
  })
}))
vi.mock('../proposals/contentTypes', () => ({
  proposalType: { sm: { getStateList: () => [] } }
}))
vi.mock('../proposals/useProposalStore', () => ({ default: () => ({}) }))
vi.mock('../rooms/useRoom', () => ({
  default: () => ({
    handleBroadcast,
    hasSpeakerLists: computed(() => false),
    isBroadcasting,
    meetingRoom: computed(() => undefined),
    roomOpenPoll: computed(() => undefined)
  })
}))
vi.mock('../speakerLists/useSpeakerSystem', () => ({
  default: () => ({ systemActiveList: computed(() => undefined) })
}))
vi.mock('./usePlenary', async (original) => ({
  ...(await original<object>()),
  default: () => ({
    isBroadcastingAI: computed(() => true),
    selectedProposals: computed(() => [{ pk: 1 }]),
    stateFilter: shallowRef([])
  })
}))

const { Empty, Slot } = vi.hoisted(() => ({
  Empty: { render: () => null },
  Slot: { template: '<div><slot /></div>' }
}))
vi.mock('../speakerLists/SpeakerHandling.vue', () => ({ default: Empty }))
vi.mock('./AgendaNavigation.vue', () => ({ default: Empty }))
vi.mock('./AppBar.vue', () => ({ default: Slot }))
vi.mock('./BroadcastMenu.vue', () => ({ default: Empty }))
vi.mock('./DecisionsTab.vue', () => ({ default: Empty }))
vi.mock('./PollModal.vue', () => ({ default: Empty }))
vi.mock('./StartOtherPollModal.vue', () => ({ default: Empty }))
vi.mock('./StartPollModal.vue', () => ({ default: Empty }))

beforeEach(() => {
  handleBroadcast.mockReset()
  openModal.mockReset()
})

describe.each(['Accept / Reject / Abstain', 'Other voting method…'])(
  'closing the dialog for starting a poll: %s',
  (method) => {
    /** Opens the dialog, and returns what's called when it closes */
    async function openDialog(): Promise<() => void> {
      const wrapper = mount(Plenary, {
        props: { meetingId: 1, agendaId: 2, roomId: 3, tab: 'decisions' },
        global: {
          plugins: [vuetify, i18n],
          stubs: { RouterLink: true, VMain: Slot, VMenu: Slot }
        }
      })
      await wrapper
        .findAllComponents(VListItem)
        .find((item) => item.props('title') === method)!
        .trigger('click')
      expect(openModal).toHaveBeenCalledOnce()
      return openModal.mock.calls[0][0].onClose
    }

    test('ends the broadcast of the poll', async () => {
      isBroadcasting.value = true
      const close = await openDialog()
      close()
      expect(handleBroadcast.mock.calls).toEqual([[{ poll: null }]])
    })

    test("leaves someone else's broadcast alone", async () => {
      isBroadcasting.value = false
      const close = await openDialog()
      close()
      expect(handleBroadcast).not.toHaveBeenCalled()
    })

    test('also if they took over while it was open', async () => {
      isBroadcasting.value = true
      const close = await openDialog()
      isBroadcasting.value = false
      close()
      expect(handleBroadcast).not.toHaveBeenCalled()
    })
  }
)
