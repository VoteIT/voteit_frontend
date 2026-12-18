import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

import { provideDraftGuard, useDraft } from './useDraftGuard'

const { mockDialogQuery } = vi.hoisted(() => ({ mockDialogQuery: vi.fn() }))
vi.mock('@/utils', () => ({ dialogQuery: mockDialogQuery }))

let text = ''
let active = true

const Editor = defineComponent({
  setup() {
    useDraft(() => !!text)
    return () => h('div')
  }
})
const Page = defineComponent({
  setup() {
    provideDraftGuard({
      isSamePage: (to, from) => to.params.id === from.params.id,
      getMessage: () => 'Leave?',
      isActive: () => active
    })
    return () => h(Editor)
  }
})

async function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/page/:id/:tab?', component: Page },
      { path: '/other', component: { render: () => h('div') } }
    ]
  })
  await router.push('/page/1')
  mount({ render: () => h(RouterView) }, { global: { plugins: [router] } })
  await flushPromises()
  return router
}

beforeEach(() => {
  text = ''
  active = true
  mockDialogQuery.mockReset()
})

describe('useDraftGuard', () => {
  test('lets the user go when nothing is written', async () => {
    const router = await mountPage()
    await router.push('/other')
    expect(mockDialogQuery).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/other')
  })

  test.each(['/other', '/page/2'])('asks before going to %s', async (path) => {
    const router = await mountPage()
    text = 'Draft'
    mockDialogQuery.mockResolvedValueOnce(false)
    await router.push(path)
    expect(router.currentRoute.value.path).toBe('/page/1')
    mockDialogQuery.mockResolvedValueOnce(true)
    await router.push(path)
    expect(router.currentRoute.value.path).toBe(path)
  })

  test("doesn't ask within the page", async () => {
    const router = await mountPage()
    text = 'Draft'
    await router.push('/page/1/tab')
    expect(mockDialogQuery).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/page/1/tab')
  })

  test("doesn't ask when there is nothing to stay for", async () => {
    const router = await mountPage()
    text = 'Draft'
    active = false
    await router.push('/other')
    expect(mockDialogQuery).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/other')
  })
})
