import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import { nextTick, type Component } from 'vue'
import { createI18n } from 'vue-i18n'
import { VRangeSlider } from 'vuetify/components'

import vuetify from '@/plugins/vuetify'
import ApprovalSettings from './ApprovalSettings.vue'
import RepeatedIRVSettings from './RepeatedIRVSettings.vue'
import RepeatedSchulzeSettings from './RepeatedSchulzeSettings.vue'
import SchulzeSettings from './SchulzeSettings.vue'
import ScottishSTVSettings from './ScottishSTVSettings.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en: {} },
  missingWarn: false
})

function mountSettings(
  component: Component,
  proposals: number,
  settings: Record<string, unknown>
) {
  const wrapper = mount(component, {
    global: { plugins: [i18n, vuetify] },
    props: { modelValue: { stars: 5, ...settings }, proposals }
  })
  return {
    checkbox: () =>
      wrapper.get<HTMLInputElement>('input[type="checkbox"]').element,
    emitted: () => wrapper.emitted('update:modelValue')?.at(-1)?.[0],
    setProposals: (proposals: number) => wrapper.setProps({ proposals }),
    wrapper,
    toggleDeny: (value: boolean) =>
      wrapper.get('input[type="checkbox"]').setValue(value)
  }
}

describe.each([
  ['Schulze', SchulzeSettings, {}],
  ['Repeated Schulze', RepeatedSchulzeSettings, { winners: null }]
])('%s deny proposal', (_, component, extra) => {
  test('is required with two proposals only', async () => {
    const { checkbox, emitted, setProposals } = mountSettings(component, 3, {
      deny_proposal: false,
      ...extra
    })
    expect(checkbox().checked).toBe(false)
    expect(checkbox().disabled).toBe(false)

    await setProposals(2)
    expect(emitted()).toMatchObject({ deny_proposal: true })
    expect(checkbox().checked).toBe(true)
    expect(checkbox().disabled).toBe(true)

    await setProposals(3)
    expect(emitted()).toMatchObject({ deny_proposal: false })
    expect(checkbox().checked).toBe(false)
    expect(checkbox().disabled).toBe(false)
  })

  test('keeps the choice when the proposal count changes', async () => {
    const { checkbox, emitted, setProposals, toggleDeny } = mountSettings(
      component,
      3,
      { deny_proposal: false, ...extra }
    )
    await toggleDeny(true)
    expect(emitted()).toMatchObject({ deny_proposal: true })

    await setProposals(2)
    await setProposals(3)
    expect(checkbox().checked).toBe(true)

    await toggleDeny(false)
    expect(emitted()).toMatchObject({ deny_proposal: false })
  })
})

describe('Repeated Schulze winners', () => {
  test('rank all when there are too few proposals', async () => {
    const { emitted, setProposals } = mountSettings(
      RepeatedSchulzeSettings,
      4,
      { deny_proposal: false, winners: 3 }
    )
    await setProposals(2)
    expect(emitted()).toMatchObject({ deny_proposal: true, winners: null })
    await setProposals(4)
    expect(emitted()).toMatchObject({ deny_proposal: false, winners: 3 })
  })

  test('may equal the proposal count only with a deny proposal', async () => {
    const { emitted, setProposals, toggleDeny } = mountSettings(
      RepeatedSchulzeSettings,
      4,
      { deny_proposal: false, winners: 3 }
    )
    await setProposals(3)
    expect(emitted()).toMatchObject({ winners: null })
    await toggleDeny(true)
    expect(emitted()).toMatchObject({ winners: 3 })
  })
})

describe('Proposal count limits', () => {
  test.each([
    ['STV winners', ScottishSTVSettings, { winners: 4 }, { winners: 2 }],
    ['approval min', ApprovalSettings, { min: 4, max: 0 }, { min: 2, max: 0 }],
    ['approval max', ApprovalSettings, { min: 1, max: 4 }, { min: 1, max: 0 }],
    [
      'repeated IRV',
      RepeatedIRVSettings,
      { min: 4, max: 4, winners: 4 },
      { min: 3, max: 0, winners: 3 }
    ],
    [
      'repeated IRV without range',
      RepeatedIRVSettings,
      { min: null, max: null, winners: 4 },
      { min: null, max: null, winners: 3 }
    ]
  ])('%s', async (_, component, settings, limited) => {
    const { emitted, setProposals } = mountSettings(component, 5, {
      ...settings
    })
    expect(emitted()).toBeUndefined()
    await setProposals(3)
    expect(emitted()).toMatchObject(limited)
    await setProposals(5)
    expect(emitted()).toMatchObject(settings)

    // Already too high when the form is opened
    const opened = mountSettings(component, 3, { ...settings })
    await nextTick()
    expect(opened.emitted()).toMatchObject(limited)
  })

  test.each([
    ['approval', ApprovalSettings, 2],
    ['repeated IRV', RepeatedIRVSettings, 3]
  ])('%s range reset stays within limits', async (_, component, min) => {
    const { emitted, setProposals, wrapper } = mountSettings(component, 5, {
      min: 4,
      max: 0,
      winners: 2
    })
    await setProposals(3)
    const reset = wrapper.get<HTMLButtonElement>('button')
    expect(reset.element.disabled).toBe(true)

    wrapper.getComponent(VRangeSlider).vm.$emit('update:modelValue', [1, 2])
    await nextTick()
    expect(emitted()).toMatchObject({ min: 1, max: 2 })
    expect(reset.element.disabled).toBe(false)

    await reset.trigger('click')
    expect(emitted()).toMatchObject({ min, max: 0 })
  })

  test('too many repeated IRV winners is an error when typed', async () => {
    const { emitted, setProposals, wrapper } = mountSettings(
      RepeatedIRVSettings,
      5,
      { min: 1, max: 0, winners: 2 }
    )
    // Or the validation on mount may finish last
    await flushPromises()
    const field = wrapper.get<HTMLInputElement>('input[type="number"]')
    await field.setValue('6')
    await flushPromises()
    expect(field.element.value).toBe('6')
    expect(emitted()).toMatchObject({ winners: 6 })
    expect(wrapper.text()).toContain('rules.maxValue')

    await setProposals(4)
    await flushPromises()
    expect(emitted()).toMatchObject({ winners: 4 })
    expect(wrapper.text()).not.toContain('rules.maxValue')

    await field.setValue('')
    await setProposals(3)
    await flushPromises()
    expect(field.element.value).toBe('')
    expect(wrapper.text()).toContain('rules.required')
  })

  test('requiring all proposals in an approval poll is an error', async () => {
    const { wrapper } = mountSettings(ApprovalSettings, 3, { min: 1, max: 0 })
    const slider = wrapper.getComponent(VRangeSlider)
    slider.vm.$emit('update:modelValue', [3, 3])
    await flushPromises()
    expect(slider.props('modelValue')).toEqual([3, 3])
    expect(wrapper.text()).toContain('poll.dutt.cantRequireAll')
  })
})
