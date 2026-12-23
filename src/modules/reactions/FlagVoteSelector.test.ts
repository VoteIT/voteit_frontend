import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { computed } from 'vue'
import { VBtn, VListItem, VToolbar } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import type { Proposal } from '../proposals/types'
import FlagVoteSelector from './FlagVoteSelector.vue'
import type { ReactionButton, ReactionRelation } from './types'

const { buttons, dialogQuery, flagged, getMeetingButtons, reacted } =
  vi.hoisted(() => {
    const buttons: Partial<ReactionButton>[] = []
    return {
      buttons,
      dialogQuery: vi.fn(),
      // Proposals by button
      flagged: new Map<number, number[]>(), // By anyone
      getMeetingButtons: vi.fn(() => buttons),
      reacted: new Map<number, number[]>() // By current user
    }
  })

vi.mock('@/utils', async (original) => ({
  ...(await original<object>()),
  dialogQuery
}))
vi.mock('../meetings/useMeetingId', () => ({
  default: () => computed(() => 1)
}))
vi.mock('./useReactionStore', () => ({
  default: () => ({
    getButtonReactionCount: (
      { pk }: ReactionButton,
      { object_id }: ReactionRelation
    ) => (flagged.get(pk)?.includes(object_id) ? 1 : 0),
    getMeetingButtons,
    getUserReaction: (
      { pk }: ReactionButton,
      { object_id }: ReactionRelation
    ) => (reacted.get(pk)?.includes(object_id) ? { pk: 1 } : undefined)
  })
}))

const BOARD = { pk: 1, flag_mode: true, title: 'Board', vote_template: true }
const LIKE = { pk: 2, flag_mode: false, title: 'Like', vote_template: true }

beforeEach(() => {
  buttons.length = 0
  dialogQuery.mockReset().mockResolvedValue(true)
  flagged.clear()
  reacted.clear()
})

function mountSelector(warn = false) {
  const wrapper = mount(FlagVoteSelector, {
    props: {
      proposals: [{ pk: 11 }, { pk: 12 }, { pk: 13 }] as Proposal[],
      warn
    },
    global: {
      plugins: [vuetify, i18n],
      stubs: {
        VMenu: {
          template: '<div><slot name="activator" :props="{}" /><slot /></div>'
        }
      }
    }
  })
  return {
    async click() {
      await wrapper.getComponent(VBtn).trigger('click')
      await flushPromises()
    },
    selected: () => wrapper.emitted('selected'),
    wrapper
  }
}

test('is hidden unless any of the proposals are marked', () => {
  buttons.push(BOARD, LIKE)
  flagged.set(BOARD.pk, [99]) // In another poll
  const { wrapper } = mountSelector()
  expect(getMeetingButtons).toHaveBeenCalledWith(1, 'proposal', 'vote:template')
  expect(wrapper.findComponent(VToolbar).exists()).toBe(false)
})

test('a flag selects the proposals it is set on', async () => {
  buttons.push(BOARD)
  flagged.set(BOARD.pk, [13, 11, 99])
  const { click, selected } = mountSelector()
  await click()
  expect(selected()).toEqual([[[11, 13]]])
})

test("a reaction selects the user's own, not those of others", async () => {
  buttons.push(LIKE)
  flagged.set(LIKE.pk, [11, 12])
  reacted.set(LIKE.pk, [12])
  const { click, selected } = mountSelector()
  await click()
  expect(selected()).toEqual([[[12]]])
})

test('there is a menu when several can be used', async () => {
  buttons.push(BOARD, LIKE, { ...BOARD, pk: 3, title: 'Unused' })
  flagged.set(BOARD.pk, [11])
  reacted.set(LIKE.pk, [12])
  const { selected, wrapper } = mountSelector()
  const items = wrapper.findAllComponents(VListItem)
  expect(items.map((item) => item.props('title'))).toEqual(['Board', 'Like'])
  await items[1].trigger('click')
  expect(selected()).toEqual([[[12]]])
})

test('asks before replacing a valid vote', async () => {
  buttons.push(BOARD)
  flagged.set(BOARD.pk, [11])
  const { click, selected } = mountSelector(true)
  dialogQuery.mockResolvedValueOnce(false)
  await click()
  expect(dialogQuery.mock.calls[0][0]).toContain('"Board"')
  expect(selected()).toBeUndefined()
  await click()
  expect(selected()).toEqual([[[11]]])
})

test('does not ask when there is nothing to replace', async () => {
  buttons.push(BOARD)
  flagged.set(BOARD.pk, [11])
  const { click } = mountSelector()
  await click()
  expect(dialogQuery).not.toHaveBeenCalled()
})
