import { first } from 'itertools'
import { computed, MaybeRefOrGetter, shallowReactive, toValue } from 'vue'

import { meetingComponentType } from './contentTypes'
import { ComponentBase } from './types'

const meetingComponents = shallowReactive(new Map<number, ComponentBase>())

meetingComponentType.updateMap(meetingComponents, {
  participants: 'meeting',
  moderators: 'meeting'
})

/**
 * A meeting's component by name, as currently in store
 */
export function getMeetingComponent(meeting: number, name: string) {
  return first(
    meetingComponents.values(),
    (c) => c.meeting === meeting && c.component_name === name
  )
}

export default function useMeetingComponent<T extends ComponentBase>(
  meeting: MaybeRefOrGetter<number>,
  name: string
) {
  const component = computed(() => getMeetingComponent(toValue(meeting), name))
  const componentActive = computed(() => component.value?.enabled ?? false)

  async function setComponentState(enabled: boolean) {
    if (!component.value) throw new Error(`No component loaded`)
    await meetingComponentType.api.patch(component.value.pk, { enabled })
  }

  async function addComponent(settings: T['settings'], enabled = false) {
    const data = await meetingComponentType.api.add({
      component_name: name,
      enabled,
      meeting: toValue(meeting),
      settings
    })
    meetingComponents.set(data.pk, data)
  }

  return {
    component,
    componentActive,
    addComponent,
    setComponentState
  }
}
