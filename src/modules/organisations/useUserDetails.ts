import { useDebounceFn } from '@vueuse/core'
import { chunked, map } from 'itertools'
import { isRef, MaybeRefOrGetter, shallowReactive, toValue, watch } from 'vue'

import { MeetingRoles, OrganisationRoles } from '@/composables/types'
import restApi from '@/utils/restApi'
import { socket } from '@/socket'

import { IUser } from './types'

const userDetails = shallowReactive(new Map<number, IUser>())

socket.registerTypeHandler('user', ({ action, payload }) => {
  switch (action) {
    case 'inv': {
      const { pk } = payload as { pk: number }
      userDetails.delete(pk)
      break
    }
    default:
      console.warn(`Got unknown user message type '${action}'`)
  }
})

interface QueueContext {
  queue: Set<number>
  fetch: () => void
  loading: boolean
}

const TIMEOUT = 50
export const CHUNK_SIZE = 100
const contextQueues = new Map<string, QueueContext>()

function getContextKey(id: number | undefined): string {
  return id ? `meeting:${id}` : 'org'
}

function getOrCreateQueue(key: string): QueueContext {
  if (!contextQueues.has(key)) {
    contextQueues.set(key, {
      queue: new Set(),
      fetch: useDebounceFn(() => fetchMultiple(key), TIMEOUT),
      loading: false
    })
  }
  return contextQueues.get(key)!
}

/**
 * Fetches any users requested for this context.
 */
async function fetchMultiple(key: string) {
  const ctx = getOrCreateQueue(key)
  const missing = [...ctx.queue].filter((pk) => !userDetails.has(pk))
  if (ctx.loading || !missing.length) return
  const ctxId = key === 'org' ? undefined : Number(key.split(':')[1])
  const ep = ctxId ? 'meeting-roles/' : 'organisation-roles/'
  ctx.queue.clear()
  ctx.loading = true
  // Ids go in the URL, so request them in chunks to stay within URL length limits
  const requests = map(chunked(missing, CHUNK_SIZE), async (chunk) => {
    const params = { context: ctxId, user_id_in: chunk.join(',') }
    const data = await restApi.get<MeetingRoles[] | OrganisationRoles[]>(ep, {
      params
    })
    for (const { user } of data) userDetails.set(user.pk, user)
  })
  // A failed chunk leaves its users missing, to be queued again on the next getUser
  await Promise.allSettled(requests)
  ctx.loading = false
  // Did another getUser get called while fetching? Then go again, because we don't know if that fetch was triggered while loading.
  if (ctx.queue.size) fetchMultiple(key)
}

export default function useUserDetails(meetingId?: MaybeRefOrGetter<number>) {
  if (isRef(meetingId) || typeof meetingId === 'function')
    watch(
      () => toValue(meetingId),
      (_newId, oldId) => {
        const key = getContextKey(oldId || undefined)
        contextQueues.get(key)?.queue.clear()
      }
    )

  function fetchUserDetails(user: number) {
    // Avoid getting participants in several requests by queueing, and debouncing the fetch.
    const ctxId = toValue(meetingId) || undefined
    const key = getContextKey(ctxId)
    const ctx = getOrCreateQueue(key)
    if (!ctx.queue.has(user)) {
      ctx.queue.add(user)
      ctx.fetch()
    }
  }

  /**
   * To be used in computed objects. Returns user object if in storage.
   * If not in storage, fetch user from API, using queue system.
   * @param user User primary key
   */
  function getUser(user: number) {
    // Queue for fetch if not in store
    if (!userDetails.has(user)) fetchUserDetails(user)
    return userDetails.get(user)
  }

  function setUser(user: IUser) {
    userDetails.set(user.pk, user)
  }

  return {
    getUser,
    setUser
  }
}
