import {
  computed,
  effectScope,
  EffectScope,
  MaybeRefOrGetter,
  shallowRef,
  toValue,
  watch
} from 'vue'
import { tryOnScopeDispose } from '@vueuse/core'

import { meetingSettingsPlugins } from './registry'
import useMeeting from './useMeeting'
import useRequiredComponent from './useRequiredComponent'
import './controlPanels'

function createAttention(meetingId: number) {
  const id = computed(() => meetingId)
  const { canChange, meeting } = useMeeting(id)

  // Panels register at import time, so the set is fixed by now
  const attention = new Map(
    meetingSettingsPlugins.getPlugins().map((p) => [
      p.id,
      // Panels for meeting components have the component name as id
      p.useRequiresAttention?.(id) ??
        useRequiredComponent(id, p.id).warnRequired
    ])
  )

  const attentionIds = computed(() => {
    if (!meeting.value || !canChange.value) return new Set<string>()
    return new Set(
      meetingSettingsPlugins
        .getActivePlugins(meeting.value)
        .filter((p) => attention.get(p.id)?.value)
        .map((p) => p.id)
    )
  })

  return { attentionIds }
}

type Attention = ReturnType<typeof createAttention>

/**
 * One instance per meeting, kept while anyone uses it. Each runs in its own
 * scope, so it doesn't depend on whichever component asked for it first.
 */
const instances = new Map<
  number,
  { attention: Attention; scope: EffectScope; users: number }
>()

function acquire(meetingId: number) {
  let instance = instances.get(meetingId)
  if (!instance) {
    const scope = effectScope(true)
    const attention = scope.run(() => createAttention(meetingId))!
    instance = { attention, scope, users: 0 }
    instances.set(meetingId, instance)
  }
  instance.users++
  return instance.attention
}

function release(meetingId: number) {
  const instance = instances.get(meetingId)
  if (!instance || --instance.users > 0) return
  instance.scope.stop()
  instances.delete(meetingId)
}

/**
 * Which meeting control panels require attention. Calls each panel's
 * attention composable, so use it from setup.
 *
 * Shared between components, so each panel's attention composable (and
 * whatever it fetches) runs once per meeting, however many places show
 * attention.
 */
export default function useControlPanelAttention(
  meetingId: MaybeRefOrGetter<number>
) {
  let held: number | undefined
  const current = shallowRef<Attention>()

  watch(
    () => toValue(meetingId),
    (id) => {
      current.value = acquire(id)
      if (held !== undefined) release(held)
      held = id
    },
    { immediate: true }
  )
  tryOnScopeDispose(() => {
    if (held !== undefined) release(held)
  })

  const attentionIds = computed(
    () => current.value?.attentionIds.value ?? new Set<string>()
  )

  function requiresAttention(id: string) {
    return attentionIds.value.has(id)
  }

  const hasAttention = computed(() => attentionIds.value.size > 0)

  return { attentionIds, hasAttention, requiresAttention }
}
