import { beforeEach, describe, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'

import useAgendaTabs from './useAgendaTabs'

const { content, push, replace } = vi.hoisted(() => ({
  content: { canAddPoll: false, documents: false, polls: false },
  push: vi.fn(),
  replace: vi.fn()
}))

vi.mock('vue-router', () => ({ useRouter: () => ({ push, replace }) }))
vi.mock('../meetings/useMeetingStore', () => ({
  default: () => ({ getMeeting: () => ({ title: 'Meeting' }) })
}))
vi.mock('../polls/usePollStore', () => ({
  default: () => ({ anyAiPoll: () => content.polls })
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({ anyAiDocument: () => content.documents })
}))
vi.mock('./useAgendaItem', () => ({
  default: () => ({
    agendaItem: ref({ pk: 1, meeting: 1, title: 'Item' }),
    canAddPoll: ref(content.canAddPoll)
  })
}))

function setup(tab?: string, isLoading = false) {
  const loading = ref(isLoading)
  const result = effectScope().run(() =>
    useAgendaTabs(ref(1), ref(tab), loading)
  )!
  return { ...result, loading }
}

beforeEach(() => {
  Object.assign(content, { canAddPoll: false, documents: false, polls: false })
  vi.clearAllMocks()
})

describe('useAgendaTabs', () => {
  test('only has tabs with something in them', () => {
    expect(setup().tabs.value).toEqual(['overview', 'proposals'])
    Object.assign(content, { documents: true, polls: true })
    expect(setup().tabs.value).toEqual([
      'overview',
      'documents',
      'proposals',
      'polls'
    ])
  })

  test('has polls for those who can add one', () => {
    content.canAddPoll = true
    expect(setup().tabs.value).toContain('polls')
  })

  test('is on the overview without a tab in the route', () => {
    expect(setup().currentTab.value).toBe('overview')
    expect(replace).not.toHaveBeenCalled()
  })

  test.each(['documents', 'nonsense'])(
    'falls back to the overview when there is no %s tab',
    (tab) => {
      expect(setup(tab).currentTab.value).toBe('overview')
      expect(replace).toHaveBeenCalledOnce()
      expect(replace.mock.calls[0][0].params).not.toHaveProperty('tab')
    }
  )

  test('waits for the content before giving up a tab', async () => {
    const { currentTab, loading } = setup('documents', true)
    expect(currentTab.value).toBe('documents')
    expect(replace).not.toHaveBeenCalled()
    loading.value = false
    await nextTick()
    expect(currentTab.value).toBe('overview')
    expect(replace).toHaveBeenCalledOnce()
  })

  test('puts the selected tab in the route', async () => {
    const { setTab } = setup()
    await setTab('overview')
    expect(push).not.toHaveBeenCalled()
    await setTab('proposals')
    expect(push.mock.calls[0][0].params.tab).toBe('proposals')
  })
})
