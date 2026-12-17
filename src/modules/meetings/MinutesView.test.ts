import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'

import vuetify from '@/plugins/vuetify'
import { openDialogEvent } from '@/utils/events'
import { ApiError } from '@/utils/restApi'
import MinutesView from './MinutesView.vue'

const { mockList, state } = vi.hoisted(() => ({
  mockList: vi.fn(),
  state: {} as { meetingId: import('vue').Ref<number> }
}))

vi.mock('./useMeeting', async () => {
  const { computed } = await import('vue')
  return {
    default: () => ({
      isFinishedMeeting: computed(() => true),
      meeting: computed(() => ({ title: 'Test Meeting', body: '' }))
    })
  }
})
vi.mock('@/composables/useContextRoles', () => ({
  default: vi.fn().mockReturnValue({ getUserRoles: vi.fn(), hasRole: vi.fn() })
}))
vi.mock('./useMeetingId', () => ({ default: () => state.meetingId }))
vi.mock('./useMeetingTitle', () => ({ default: vi.fn() }))
vi.mock('./useGroupStore', () => ({
  default: () => ({ getMeetingGroup: vi.fn() })
}))
vi.mock('./useTags', () => ({ default: vi.fn() }))
vi.mock('../agendas/useAgenda', async () => {
  const { computed } = await import('vue')
  return {
    default: () => ({
      agenda: computed(() => [
        { pk: 1, state: 'ongoing', title: 'First' },
        { pk: 2, state: 'ongoing', title: 'Second' }
      ])
    })
  }
})
vi.mock('../agendas/contentTypes', () => ({
  agendaItemType: {
    api: { list: mockList },
    sm: { getState: () => ({ translate: () => 'state' }) }
  }
}))
vi.mock('../proposals/contentTypes', () => ({
  proposalType: { sm: { getState: () => ({ translate: () => 'state' }) } }
}))
vi.mock('../proposals/useProposalStore', () => ({
  default: () => ({ getAiProposals: () => [] })
}))
vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return { ...actual, useRouter: vi.fn(() => ({ push: vi.fn() })) }
})
vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return { ...actual, useI18n: () => ({ t: (key: string) => key }) }
})

const BODIES = [
  { pk: 1, body: '<p>First body</p>' },
  { pk: 2, body: '' }
]

function mountMinutes() {
  // @ts-ignore — vue-tsc cannot resolve mount overloads for script setup components
  return mount(MinutesView, {
    global: {
      plugins: [vuetify],
      stubs: { CheckboxMultipleSelect: true, Tag: true, User: true },
      mocks: { $t: (key: string) => key }
    }
  })
}
type Wrapper = ReturnType<typeof mountMinutes>

async function selectPreset(wrapper: Wrapper, value: string) {
  await wrapper.find(`button[value="${value}"]`).trigger('click')
  await flushPromises()
}

const bodySwitch = (wrapper: Wrapper) =>
  wrapper.find<HTMLInputElement>('input[aria-label="minutes.showAIBody"]')

const printButton = (wrapper: Wrapper) =>
  wrapper
    .findAll<HTMLButtonElement>('button')
    .find((b) => b.text() === 'minutes.print')!

beforeEach(() => {
  vi.restoreAllMocks()
  state.meetingId = ref(1)
  mockList.mockReset()
  mockList.mockResolvedValue(BODIES)
})

test('agenda bodies are off and not fetched in any preset', async () => {
  const wrapper = mountMinutes()
  for (const preset of ['documents', 'minutes', 'remaining']) {
    await selectPreset(wrapper, preset)
    expect(bodySwitch(wrapper).element.checked).toBe(false)
  }
  expect(mockList).not.toHaveBeenCalled()
  expect(wrapper.text()).not.toContain('First body')
})

test('fetches agenda bodies once, when turned on', async () => {
  const wrapper = mountMinutes()
  await selectPreset(wrapper, 'documents')

  await bodySwitch(wrapper).setValue(true)
  await flushPromises()
  expect(mockList).toHaveBeenCalledWith({ meeting: 1 })
  expect(wrapper.text()).toContain('First body')
  // Nothing rendered for the empty one
  expect(wrapper.findAll('.ql-editor')).toHaveLength(1)
  expect(wrapper.text().match(/minutes\.noInformation/g)).toHaveLength(1)

  await bodySwitch(wrapper).setValue(false)
  expect(wrapper.text()).not.toContain('First body')
  await bodySwitch(wrapper).setValue(true)
  await flushPromises()
  expect(wrapper.text()).toContain('First body')
  expect(mockList).toHaveBeenCalledOnce()
})

test('print is disabled until agenda bodies have loaded', async () => {
  let resolve!: (data: typeof BODIES) => void
  mockList.mockReturnValue(new Promise((r) => (resolve = r)))
  const wrapper = mountMinutes()
  await selectPreset(wrapper, 'documents')
  expect(printButton(wrapper).element.disabled).toBe(false)

  await bodySwitch(wrapper).setValue(true)
  expect(printButton(wrapper).element.disabled).toBe(true)

  resolve(BODIES)
  await flushPromises()
  expect(printButton(wrapper).element.disabled).toBe(false)
})

test('turns the switch off when fetching fails, and allows a retry', async () => {
  mockList.mockRejectedValueOnce(
    new ApiError(500, null, new Headers(), 'Server Error')
  )
  const dialogSpy = vi.spyOn(openDialogEvent, 'emit')
  const wrapper = mountMinutes()
  await selectPreset(wrapper, 'documents')

  await bodySwitch(wrapper).setValue(true)
  await flushPromises()
  expect(dialogSpy).toHaveBeenCalledOnce()
  expect(bodySwitch(wrapper).element.checked).toBe(false)

  await bodySwitch(wrapper).setValue(true)
  await flushPromises()
  expect(mockList).toHaveBeenCalledTimes(2)
  expect(wrapper.text()).toContain('First body')
})

test('fetches again when the meeting changes', async () => {
  const wrapper = mountMinutes()
  await selectPreset(wrapper, 'documents')
  await bodySwitch(wrapper).setValue(true)
  await flushPromises()

  mockList.mockResolvedValue([{ pk: 1, body: '<p>Other body</p>' }])
  state.meetingId.value = 2
  await flushPromises()
  expect(mockList).toHaveBeenLastCalledWith({ meeting: 2 })
  expect(wrapper.text()).toContain('Other body')
  expect(wrapper.text()).not.toContain('First body')
})
