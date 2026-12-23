import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { shallowRef } from 'vue'
import { VBtn } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import { i18n } from '@/utils/locales'

import type { Poll } from './types'
import WithheldResult from './WithheldResult.vue'

const { ResultStub, sendEvent } = vi.hoisted(() => ({
  ResultStub: {
    props: ['abstainCount', 'proposals', 'result'],
    render: () => null
  },
  sendEvent: vi.fn()
}))
const canChangeState = shallowRef(true)
const poll = shallowRef<Partial<Poll>>({})

vi.mock('./usePoll', () => ({
  default: () => ({
    canChangeState,
    poll,
    resultComponent: shallowRef(ResultStub)
  })
}))
vi.mock('./contentTypes', () => ({ pollType: { sm: { sendEvent } } }))

// Missing in happy-dom, but used by v-dialog
vi.stubGlobal('visualViewport', new EventTarget())

enableAutoUnmount(afterEach)

const RESULT = { approved: [1], denied: [2], vote_count: 3 }
const SHOW = 'Show result'
const CONFIRM = 'I understand and want to show the result'
const PUBLISH = 'Publish result now'

beforeEach(() => {
  sendEvent.mockReset().mockResolvedValue('finished')
  canChangeState.value = true
  poll.value = { pk: 1, abstain_count: 4, proposals: [1, 2], result: RESULT }
})

function mountResult() {
  const wrapper = mount(WithheldResult, {
    attachTo: document.body,
    props: { pollId: 1 },
    global: { plugins: [vuetify, i18n] }
  })
  const button = (text: string) =>
    wrapper.findAllComponents(VBtn).find((b) => b.props('text') === text)
  return {
    button,
    async click(text: string) {
      await button(text)!.trigger('click')
      await flushPromises()
    },
    async close() {
      await wrapper
        .findAllComponents(VBtn)
        .find((b) => b.props('icon') === 'mdi-close')!
        .trigger('click')
      await flushPromises()
    },
    result: () => wrapper.findComponent(ResultStub),
    wrapper
  }
}

test('can not be shown by those who only know that it is withheld', () => {
  // The server leaves the result out for them
  poll.value = { ...poll.value, result: undefined }
  const { button, wrapper } = mountResult()
  expect(wrapper.text()).toContain('not published yet')
  expect(button(SHOW)).toBeUndefined()
})

test('is shown only after a warning', async () => {
  const { button, click, result } = mountResult()
  expect(result().exists()).toBe(false)
  await click(SHOW)
  expect(document.body.textContent).toContain('preview a withheld poll result')
  expect(result().exists()).toBe(false)
  expect(button(PUBLISH)).toBeUndefined()

  await click(CONFIRM)
  expect(result().props()).toEqual({
    abstainCount: 4,
    proposals: [1, 2],
    result: RESULT
  })
})

test('warns again when opened a second time', async () => {
  const { button, click, close, result } = mountResult()
  await click(SHOW)
  await click(CONFIRM)
  await close()
  await click(SHOW)
  expect(result().exists()).toBe(false)
  expect(button(CONFIRM)).toBeDefined()
})

test('is published once confirmed', async () => {
  const { click } = mountResult()
  await click(SHOW)
  await click(CONFIRM)
  await click(PUBLISH)
  expect(sendEvent).not.toHaveBeenCalled()
  await click('Yes')
  expect(sendEvent).toHaveBeenCalledExactlyOnceWith(
    poll.value,
    'publish_result',
    expect.any(Function)
  )
})

test('can not be published without permission', async () => {
  canChangeState.value = false
  const { button, click, result } = mountResult()
  await click(SHOW)
  await click(CONFIRM)
  expect(result().exists()).toBe(true)
  expect(button(PUBLISH)).toBeUndefined()
})
