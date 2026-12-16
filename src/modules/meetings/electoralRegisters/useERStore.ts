import { filter, Predicate } from 'itertools'
import { defineStore } from 'pinia'
import { computed, shallowReactive, shallowRef } from 'vue'

import { shared, sleep } from '@/utils'
import { localeChangedEvent } from '@/utils/events'
import { isApiError } from '@/utils/restApi'

import { electoralRegisterType, erMethodType } from '../contentTypes'

import type { ElectoralRegister, ErMethod } from './types'

/** Longest wait before asking again for a register the server failed on */
const MAX_RETRY_DELAY_MS = 5 * 60_000

export default defineStore('electoralRegisters', () => {
  const registers = shallowReactive(new Map<number, ElectoralRegister>())
  const erMethods = shallowRef<ErMethod[]>()

  electoralRegisterType.updateMap(registers, {
    participants: 'meeting',
    moderators: 'meeting'
  })

  const fetchErMethods = shared(async () => {
    if (erMethods.value) return
    try {
      erMethods.value = await erMethodType.api.list()
    } catch {} // TODO
  })

  // Method titles and descriptions are translated by the backend
  localeChangedEvent.on(async () => {
    if (!erMethods.value) return
    try {
      erMethods.value = await erMethodType.api.list()
    } catch (e) {
      console.error('Refetching electoral register methods failed', e)
    }
  })

  function filterRegisters(predicate: Predicate<ElectoralRegister>) {
    return filter(registers.values(), predicate)
  }

  function getErMethod(name: string) {
    return erMethods.value?.find((erm) => erm.name === name)
  }

  // Handle register fetching (try to avoid self-DDOS)
  const fetchingRegisters = new Set<number>() // Register ids that are already being fetched
  /**
   * Registers that failed to load, and when we may ask again. Without this,
   * every re-evaluation of a computed asking for a broken register would fire
   * off another request. The retry is scheduled rather than left to the next
   * caller, as a cached computed won't ask again until the register arrives.
   */
  const failedRegisters = new Map<
    number,
    { tries: number; retryAt: number; timer?: ReturnType<typeof setTimeout> }
  >()

  function clearFailure(pk: number) {
    clearTimeout(failedRegisters.get(pk)?.timer)
    failedRegisters.delete(pk)
  }

  // Replaces updateMap's changed handler: a ContentType keeps one per action
  electoralRegisterType.onChanged((er) => {
    registers.set(er.pk, er)
    // A register arriving by other means needs no more asking for
    clearFailure(er.pk)
  })

  function registerFailed(pk: number, error: unknown) {
    console.error(`Fetching electoral register ${pk} failed`, error)
    // Client errors (403, 404, ...) won't change by asking again
    if (isApiError(error) && error.status < 500) {
      failedRegisters.set(pk, { tries: 1, retryAt: Infinity })
      return
    }
    const tries = (failedRegisters.get(pk)?.tries ?? 0) + 1
    const delay = Math.min(2 ** tries * 5_000, MAX_RETRY_DELAY_MS)
    failedRegisters.set(pk, {
      tries,
      retryAt: Date.now() + delay,
      timer: setTimeout(() => fetchRegister(pk), delay)
    })
  }

  async function fetchRegister(pk: number) {
    // Wait 250-1250 ms to avoid self-DDOS of fetch when already got value from websocket channel
    await sleep(250 + Math.random() * 1000)
    if (registers.has(pk) || fetchingRegisters.has(pk)) return // Stop: Got it, or already fetching
    if ((failedRegisters.get(pk)?.retryAt ?? 0) > Date.now()) return // Stop: Backing off
    fetchingRegisters.add(pk)
    try {
      registers.set(pk, await electoralRegisterType.api.retrieve(pk))
      clearFailure(pk)
    } catch (e) {
      registerFailed(pk, e)
    } finally {
      fetchingRegisters.delete(pk)
    }
  }

  async function fetchMeetingRegisters(meeting: number) {
    const data = await electoralRegisterType.api.list({ meeting })
    for (const er of data) {
      registers.set(er.pk, er)
      clearFailure(er.pk)
    }
  }

  function getRegister(pk: number) {
    if (!registers.has(pk)) fetchRegister(pk) // computed objects will trigger again if registers changes
    return registers.get(pk)
  }

  function hasWeightedVotes({ weights }: ElectoralRegister) {
    return weights.some(({ weight }) => weight !== 1)
  }

  return {
    erMethods: computed(() => erMethods.value),
    fetchErMethods,
    fetchMeetingRegisters,
    fetchRegister,
    filterRegisters,
    getErMethod,
    getRegister,
    hasWeightedVotes
  }
})
