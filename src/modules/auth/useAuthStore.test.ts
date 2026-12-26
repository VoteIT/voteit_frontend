import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import useContextRoles from '@/composables/useContextRoles'
import restApi, { ApiError, NetworkError } from '@/utils/restApi'

import { profileType } from '../organisations/contentTypes'
import { IOrganisationUser, OrganisationRole } from '../organisations/types'
import useAuthStore from './useAuthStore'

const user = {
  pk: 7,
  organisation: 3,
  organisation_roles: [OrganisationRole.MeetingCreator]
} as unknown as IOrganisationUser
const other = { ...user, pk: 8 }

const list = vi.spyOn(profileType.api, 'list')
const listAction = vi.spyOn(profileType.api, 'listAction')
const patch = vi.spyOn(profileType.api, 'patch')
const restPatch = vi.spyOn(restApi, 'patch')

const apiError = (status: number) =>
  new ApiError(status, null, new Headers(), '')

beforeEach(() => {
  vi.useFakeTimers()
  for (const mock of [list, listAction, patch, restPatch]) mock.mockReset()
  listAction.mockResolvedValue([])
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('fetchAuthenticatedUser', () => {
  test('signs in the user, with roles and other accounts', async () => {
    list.mockResolvedValueOnce(user)
    listAction.mockResolvedValueOnce([other])
    const store = useAuthStore()
    expect(store.isAnonymous).toBe(false) // Not known yet
    expect(await store.fetchAuthenticatedUser()).toEqual(user)
    await vi.advanceTimersByTimeAsync(0)
    expect(store.user).toEqual(user)
    expect(store.isAuthenticated).toBe(true)
    expect(store.alternateUsers).toEqual([other])
    expect(
      useContextRoles('organisation').hasRole(
        user.organisation,
        OrganisationRole.MeetingCreator,
        user.pk
      )
    ).toBe(true)
  })

  test('401 means anonymous, and is not retried', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    list.mockRejectedValueOnce(apiError(401))
    const store = useAuthStore()
    expect(await store.fetchAuthenticatedUser()).toBeUndefined()
    expect(store.isAnonymous).toBe(true)
    expect(list).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  test('a server error is retried after a second', async () => {
    list.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(user)
    const store = useAuthStore()
    const result = store.fetchAuthenticatedUser()
    await vi.advanceTimersByTimeAsync(999)
    expect(list).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1)
    expect(await result).toEqual(user)
    expect(store.isAuthenticated).toBe(true)
  })

  test('gives up after three retries', async () => {
    list.mockRejectedValue(apiError(500))
    const store = useAuthStore()
    const result = expect(store.fetchAuthenticatedUser()).rejects.toThrow(
      'Unknown authentication error'
    )
    await vi.advanceTimersByTimeAsync(10_000)
    await result
    expect(list).toHaveBeenCalledTimes(4)
    expect(store.isAnonymous).toBe(false)
  })

  test('a network error is not retried', async () => {
    const error = new NetworkError()
    list.mockRejectedValueOnce(error)
    await expect(useAuthStore().fetchAuthenticatedUser()).rejects.toBe(error)
    expect(list).toHaveBeenCalledOnce()
  })
})

describe('logout', () => {
  test('forgets the user and the other accounts', async () => {
    const store = useAuthStore()
    store.user = user
    store.alternateUsers = [other]
    await store.logout({ keepalive: true })
    expect(listAction).toHaveBeenCalledExactlyOnceWith('logout', undefined, {
      keepalive: true
    })
    expect(store.isAnonymous).toBe(true)
    expect(store.alternateUsers).toEqual([])
  })

  test('does nothing when signed out', async () => {
    await useAuthStore().logout()
    expect(listAction).not.toHaveBeenCalled()
  })

  test('keeps the user when the request fails', async () => {
    const store = useAuthStore()
    store.user = user
    listAction.mockRejectedValueOnce(apiError(500))
    await expect(store.logout()).rejects.toThrow()
    expect(store.user).toEqual(user)
  })
})

describe('profile', () => {
  const changed = { ...user, first_name: 'Robin' }

  test('is updated from the response', async () => {
    const store = useAuthStore()
    store.user = user
    patch.mockResolvedValueOnce(changed)
    await store.updateProfile({ first_name: 'Robin' })
    expect(patch).toHaveBeenCalledWith(user.pk, { first_name: 'Robin' })
    expect(store.user).toEqual(changed)
  })

  test('image is sent as form data, also when cleared', async () => {
    const store = useAuthStore()
    store.user = user
    restPatch.mockResolvedValue(changed)
    const sentImage = () =>
      (restPatch.mock.lastCall![1] as FormData).get('image')

    await store.uploadProfileImage(new Blob(['image']))
    expect(restPatch.mock.lastCall![0]).toBe('user/7/')
    expect(sentImage()).toBeInstanceOf(Blob)
    expect(store.user).toEqual(changed)

    await store.clearProfileImage()
    expect(sentImage()).toBe('')
  })

  test('can not be changed when signed out', async () => {
    const store = useAuthStore()
    await expect(store.updateProfile({})).rejects.toThrow()
    await expect(store.clearProfileImage()).rejects.toThrow()
    expect(patch).not.toHaveBeenCalled()
    expect(restPatch).not.toHaveBeenCalled()
  })
})

test('random sort values are stable, but differ between users', () => {
  const store = useAuthStore()
  const sortValues = (_user: IOrganisationUser) => {
    store.user = _user
    return [1, 2, 3, 1_000_000].map(store.getUserRandomSortValue)
  }
  const values = sortValues(user)
  expect(sortValues(other)).not.toEqual(values)
  expect(sortValues(user)).toEqual(values)
  expect(new Set(values).size).toBe(values.length)
  for (const value of values) {
    expect(Number.isInteger(value)).toBe(true)
    expect(value).toBeGreaterThanOrEqual(0)
    expect(value).toBeLessThan(2 ** 32)
  }
})
