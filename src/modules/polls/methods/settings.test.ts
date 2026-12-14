import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import type { Component } from 'vue'
import { createI18n } from 'vue-i18n'

import vuetify from '@/plugins/vuetify'
import RepeatedSchulzeSettings from './RepeatedSchulzeSettings.vue'
import SchulzeSettings from './SchulzeSettings.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: { en: {} },
  missingWarn: false
})

function mountSettings(
  component: Component,
  proposals: number,
  settings: { deny_proposal: boolean; winners?: number | null }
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
