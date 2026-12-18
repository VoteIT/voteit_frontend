import { afterEach, describe, expect, test, vi } from 'vitest'
import { computed, ref } from 'vue'

const { agendaItems } = vi.hoisted(() => {
  const agendaItems = [
    {
      pk: 1,
      meeting: 1,
      order: 1,
      state: 'upcoming',
      title: 'Item 1',
      tags: [] as string[],
      block_proposals: false,
      block_discussion: false,
      related_modified: null
    },
    {
      pk: 2,
      meeting: 1,
      order: 2,
      state: 'upcoming',
      title: 'Item 2',
      tags: [] as string[],
      block_proposals: false,
      block_discussion: false,
      related_modified: null
    },
    {
      pk: 3,
      meeting: 1,
      order: 3,
      state: 'upcoming',
      title: 'Item 3',
      tags: [] as string[],
      block_proposals: false,
      block_discussion: false,
      related_modified: null
    }
  ]
  return { agendaItems }
})

vi.mock('./useAgendaStore', () => ({
  default: () => ({
    getAgendaItem: (pk: number) => agendaItems.find((i) => i.pk === pk),
    getAgendaItems: (predicate: (ai: (typeof agendaItems)[0]) => boolean) =>
      agendaItems.filter(predicate),
    getAgendaBody: vi.fn().mockReturnValue(undefined),
    getLastRead: vi.fn().mockReturnValue(undefined)
  })
}))

vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({ getMeeting: () => undefined })
}))

vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({ anyAiProposal: vi.fn().mockReturnValue(false) })
}))

vi.mock('../polls/usePollStore', () => ({
  default: () => ({
    allPollTitles: [],
    anyAiPoll: vi.fn().mockReturnValue(false)
  })
}))

vi.mock('../discussions/rules', () => ({
  canAddDiscussionPost: vi.fn().mockReturnValue(false)
}))

vi.mock('../polls/rules', () => ({
  canAddPoll: vi.fn().mockReturnValue(false),
  meetingAndAiOngoing: vi.fn().mockReturnValue(false)
}))

vi.mock('../proposals/rules', () => ({
  canAddProposal: vi.fn().mockReturnValue(false),
  canAddDocument: vi.fn().mockReturnValue(false),
  getProposalBlockReason: vi.fn().mockReturnValue(undefined)
}))

vi.mock('./rules', () => ({
  canChangeAgendaItem: vi.fn().mockReturnValue(false)
}))

import useAgendaItem from './useAgendaItem'
import useAgendaTags from './useAgendaTags'
import { AgendaItem } from './types'

describe('previousAgendaItem', () => {
  test('returns undefined when on the first item', () => {
    // Regression: agenda.at(-1) wraps to the last item; bracket access returns undefined
    const { previousAgendaItem } = useAgendaItem(ref(1))
    expect(previousAgendaItem.value).toBeUndefined()
  })

  test('returns the preceding item when not at the start', () => {
    const { previousAgendaItem } = useAgendaItem(ref(2))
    expect(previousAgendaItem.value).toBe(agendaItems[0])
  })
})

describe('nextAgendaItem', () => {
  test('returns undefined when on the last item', () => {
    const { nextAgendaItem } = useAgendaItem(ref(3))
    expect(nextAgendaItem.value).toBeUndefined()
  })

  test('returns the following item when not at the end', () => {
    const { nextAgendaItem } = useAgendaItem(ref(2))
    expect(nextAgendaItem.value).toBe(agendaItems[2])
  })
})

describe('with a selected agenda tag', () => {
  const { selectedAgendaTag } = useAgendaTags(
    computed(() => agendaItems as unknown as AgendaItem[])
  )

  afterEach(() => {
    selectedAgendaTag.value = undefined
    for (const ai of agendaItems) ai.tags = []
  })

  test('skips items without the tag', () => {
    agendaItems[0].tags = agendaItems[2].tags = ['budget']
    selectedAgendaTag.value = 'budget'
    expect(useAgendaItem(ref(1)).nextAgendaItem.value).toBe(agendaItems[2])
    expect(useAgendaItem(ref(3)).previousAgendaItem.value).toBe(agendaItems[0])
  })

  test('goes from an item without the tag to its nearest neighbours', () => {
    agendaItems[0].tags = agendaItems[2].tags = ['budget']
    selectedAgendaTag.value = 'budget'
    const { nextAgendaItem, previousAgendaItem } = useAgendaItem(ref(2))
    expect(nextAgendaItem.value).toBe(agendaItems[2])
    expect(previousAgendaItem.value).toBe(agendaItems[0])
  })
})
