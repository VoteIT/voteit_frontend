import { mount } from '@vue/test-utils'
import { expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { createTestingPinia } from '@pinia/testing'

import vuetify from '@/plugins/vuetify'
import UserAvatar from './UserAvatar.vue'
import { type IUser } from '@/modules/organisations/types'

vi.mock('@/modules/meetings/useMeetingId', () => ({
  default: () => ref(42)
}))

const user: IUser = {
  pk: 1,
  first_name: 'Anna',
  last_name: 'Svensson',
  userid: 'annas',
  image: null,
  img_url: null
}

function mountAvatar(user: IUser) {
  return mount(UserAvatar, {
    props: { user },
    global: { plugins: [vuetify, createTestingPinia()] }
  })
}

test('shows initials', () => {
  const wrapper = mountAvatar(user)
  expect(wrapper.text()).toBe('AS')
  expect(wrapper.find('.mdi-account-remove').exists()).toBe(false)
})

test('shows an icon for a removed user', () => {
  const wrapper = mountAvatar({
    ...user,
    first_name: '',
    last_name: '',
    userid: null,
    anonymised: '2026-12-01T00:00:00Z'
  })
  expect(wrapper.text()).toBe('')
  expect(wrapper.find('.mdi-account-remove').exists()).toBe(true)
})
