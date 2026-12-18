import { flushPromises, mount } from '@vue/test-utils'
import { expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

import useAgendaFilter from './useAgendaFilter'

test('the tag is kept between tabs and cleared between agenda items', async () => {
  let filter!: ReturnType<typeof useAgendaFilter>['agendaFilter']
  const View = defineComponent({
    setup() {
      filter = useAgendaFilter().agendaFilter
      return () => h('div')
    }
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/a/:aid/:tab?', component: View }]
  })
  await router.push('/a/1')
  mount({ render: () => h(RouterView) }, { global: { plugins: [router] } })
  await flushPromises()

  filter.tag = 'budget'
  await router.push('/a/1/proposals')
  expect(filter.tag).toBe('budget')
  await router.push('/a/2/proposals')
  expect(filter.tag).toBeNull()
})
