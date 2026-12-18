import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { computed, h, Ref, ref, toValue } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

import vuetify from '@/plugins/vuetify'

import AgendaItemView from './AgendaItemView.vue'

const { stub, updateLastRead } = vi.hoisted(() => ({
  stub: { default: { template: '<div />' } },
  updateLastRead: vi.fn()
}))

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('@/socket/useChannel', () => ({
  default: () => ({ state: ref('subscribed') })
}))
vi.mock('@/composables/usePermission', () => ({ default: vi.fn() }))
vi.mock('../meetings/useMeeting', () => ({
  default: () => ({ meeting: ref() })
}))
vi.mock('../meetings/useMeetingTitle', () => ({ default: vi.fn() }))
vi.mock('../discussions/useDiscussionStore', () => ({
  default: () => ({ getAiDiscussions: () => [] })
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({ anyAiProposal: () => false, getAiProposals: () => [] })
}))
vi.mock('../proposals/EditProposalTextModal.vue', () => ({ default: {} }))
vi.mock('./contentTypes', () => ({ agendaItemChannel: {} }))
vi.mock('./useAgenda', () => ({ default: () => ({ agenda: ref([]) }) }))
vi.mock('./useAgendaStore', () => ({
  default: () => ({
    getAgendaItem: (pk: number) => ({ pk }),
    hasNewContent: () => true,
    updateLastRead
  })
}))
vi.mock('./useAgendaItem', () => ({
  default: (pk: Ref<number>) => ({
    agendaItem: computed(() => ({ pk: toValue(pk), title: 'Item' })),
    agendaItemLastRead: ref(new Date(0)),
    canAddDocument: ref(false),
    canAddPoll: ref(false),
    canChangeAgendaItem: ref(false)
  })
}))
vi.mock('./useAgendaTabs', () => ({
  default: (_pk: unknown, tab: () => string | undefined) => ({
    currentTab: computed(() => tab() ?? 'overview'),
    setTab: vi.fn(),
    tabs: ref(['overview', 'proposals'])
  })
}))
vi.mock('./AgendaContentTab.vue', () => stub)
vi.mock('./AgendaItemToolbar.vue', () => stub)
vi.mock('./AgendaOverviewTab.vue', () => stub)
vi.mock('./AgendaPollsTab.vue', () => stub)
vi.mock('../proposals/TextDocuments.vue', () => stub)

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/a/:aid/:tab?',
        component: AgendaItemView,
        props: ({ params }) => ({
          meetingId: 1,
          agendaId: Number(params.aid),
          tab: params.tab || undefined
        })
      },
      { path: '/other', component: { render: () => h('div') } }
    ]
  })
  await router.push(path)
  mount(
    { render: () => h(RouterView) },
    { global: { plugins: [router, vuetify] } }
  )
  await flushPromises()
  return router
}

beforeEach(() => {
  updateLastRead.mockReset().mockResolvedValue(undefined)
})

test.each(['/a/2', '/other'])(
  "isn't read when going to %s from the overview",
  async (path) => {
    const router = await mountAt('/a/1')
    await router.push(path)
    await flushPromises()
    expect(updateLastRead).not.toHaveBeenCalled()
  }
)

test.each(['/a/2', '/other'])(
  'is read when going to %s after opening the proposals',
  async (path) => {
    const router = await mountAt('/a/1')
    await router.push('/a/1/proposals')
    await router.push('/a/1')
    expect(updateLastRead).not.toHaveBeenCalled()
    await router.push(path)
    await flushPromises()
    expect(updateLastRead).toHaveBeenCalledExactlyOnceWith(1)
  }
)

test('each agenda item has to be opened on its own', async () => {
  const router = await mountAt('/a/1/proposals')
  await router.push('/a/2')
  await router.push('/a/3')
  await flushPromises()
  expect(updateLastRead).toHaveBeenCalledExactlyOnceWith(1)
})
