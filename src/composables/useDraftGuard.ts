import { some } from 'itertools'
import { inject, InjectionKey, onBeforeUnmount, provide } from 'vue'
import { useEventListener } from '@vueuse/core'
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  type RouteLocationNormalized
} from 'vue-router'

import { dialogQuery } from '@/utils'

type HasDraft = () => boolean

const DraftsKey = Symbol('drafts') as InjectionKey<Set<HasDraft>>

interface DraftGuardOptions {
  /** Navigations within the page keep the drafts, and go through unasked */
  isSamePage(
    to: RouteLocationNormalized,
    from: RouteLocationNormalized
  ): boolean
  getMessage(): string
  /** Don't ask when the page has nothing to stay for */
  isActive(): boolean
}

/**
 * Ask before a route view is left, if an editor inside it has unsent text.
 * Guards run in order of registration, so call this before anything that acts
 * on the user leaving.
 */
export function provideDraftGuard(options: DraftGuardOptions) {
  const drafts = new Set<HasDraft>()
  provide(DraftsKey, drafts)

  function hasDraft() {
    return options.isActive() && some(drafts, (isDraft) => isDraft())
  }

  async function mayLeave() {
    return !hasDraft() || (await dialogQuery(options.getMessage()))
  }

  onBeforeRouteLeave(mayLeave)
  onBeforeRouteUpdate((to, from) => options.isSamePage(to, from) || mayLeave())
  useEventListener(window, 'beforeunload', (event) => {
    if (hasDraft()) event.preventDefault()
  })
}

/**
 * Have the surrounding view, if it has a draft guard, ask before this is lost.
 */
export function useDraft(hasDraft: HasDraft) {
  const drafts = inject(DraftsKey, undefined)
  drafts?.add(hasDraft)
  onBeforeUnmount(() => drafts?.delete(hasDraft))
}
