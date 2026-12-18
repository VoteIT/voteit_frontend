import { chain, filter, first, imap, type Predicate, sorted } from 'itertools'
import { computed, shallowReactive } from 'vue'
import { ComposerTranslation } from 'vue-i18n'

import { dialogQuery } from '@/utils'
import DefaultMap from '@/utils/DefaultMap'
import { localeChangedEvent } from '@/utils/events'
import restApi from '@/utils/restApi'
import { ThemeColor } from '@/utils/types'
import { IStateMeta } from '@/contentTypes/types'
import ContentAPI from '@/contentTypes/ContentAPI'

export interface StateContent<State extends string = string> {
  state: State
}

export interface StateDefinition {
  initial?: boolean
  final?: boolean
  name: string
}

interface SMEvent<State extends string> {
  name: string
  transitions: {
    cond: string[] // Event exists
    from: State
    to: State
    validators: string[] // Event is triggerable
  }[]
}

interface IStateMachine<
  State extends string = string,
  Event extends string = string
> {
  events: Record<Event, SMEvent<State>>
  states: Record<State, StateDefinition>
  name: string // name matches IProcess.adapter_name
}

type ApiMachines = Record<string, IStateMachine>
type EventValidator<T extends StateContent> = (
  obj: T,
  t: ComposerTranslation
) => string | true

type GuardTrigger = { text: string; isBlocking?: boolean }
type eventGuard<T> = (
  obj: T,
  t: ComposerTranslation
) => GuardTrigger | undefined

/**
 * Escape validation using this
 * @returns true
 */
export function noValidation(): true {
  return true
}

class ValidatorRegistry {
  private validators: Map<string, EventValidator<StateContent>>

  constructor() {
    this.validators = new Map()
  }

  private get_validator<T extends StateContent>(
    name: string
  ): EventValidator<T> {
    return this.validators.get(name) || noValidation
  }

  has(name: string) {
    return this.validators.has(name)
  }

  validate<T extends StateContent>(
    validators: Iterable<string>,
    obj: T,
    t: ComposerTranslation
  ) {
    const validationErrors = filter(
      imap(validators, (name) => this.get_validator(name)(obj, t)),
      (res) => typeof res === 'string'
    )
    if (validationErrors.length) return validationErrors
  }

  register(name: string, validator: EventValidator<any>) {
    this.validators.set(name, validator)
  }
}

const validatorsByMachine = new Map<string, ValidatorRegistry>()

export function registerValidator(
  machineName: string,
  name: string,
  validator: EventValidator<any>
) {
  if (!validatorsByMachine.has(machineName))
    validatorsByMachine.set(machineName, new ValidatorRegistry())
  validatorsByMachine.get(machineName)!.register(name, validator)
}

const stateMachines = shallowReactive(new Map<string, IStateMachine>())
/**
 * Debugging function, should only run in dev
 */
function validateStateMachines(machines: ApiMachines) {
  for (const [machineName, { events }] of Object.entries(machines)) {
    const registry = validatorsByMachine.get(machineName)
    for (const { transitions } of Object.values(events)) {
      for (const { cond, validators } of transitions) {
        for (const name of chain(validators, cond))
          if (!registry?.has(name))
            throw new Error(
              `Machine '${machineName}': missing validator '${name}'`
            )
      }
    }
  }
}

export async function fetchStateMachines() {
  const data = await restApi.get<ApiMachines>('state-machines/')
  if (import.meta.env.DEV) validateStateMachines(data)
  for (const [id, machine] of Object.entries(data))
    stateMachines.set(id, machine)
}

// State names are translated by the backend
localeChangedEvent.on(() =>
  fetchStateMachines().catch((e) =>
    console.error('Refetching state machines failed', e)
  )
)

export default function useStateMachine<
  T extends StateContent & { pk: number },
  Event extends string = never
>(name: string, meta: Record<string, IStateMeta>, api: ContentAPI<T, number>) {
  const states = computed(() => stateMachines.get(name)?.states ?? {})
  const events = computed(
    () =>
      (stateMachines.get(name)?.events as Record<
        Event,
        SMEvent<StateContent['state']>
      >) ?? {}
  )

  function getStateList(predicate?: Predicate<ReturnType<typeof getState>>) {
    return filter(
      imap(Object.keys(states.value) as T['state'][], getState),
      (s, i) => !predicate || predicate(s, i)
    )
  }

  /**
   * Does not check validators / cond
   */
  function getEventForTarget(from: T['state'], target: T['state']) {
    for (const [id, event] of Object.entries<SMEvent<StateContent['state']>>(
      events.value
    )) {
      const transition = event.transitions.find(
        (t) => t.from === from && t.to === target
      )
      if (transition) return id as Event
    }
  }

  /**
   * Returns all events whose `from` state matches `obj.state`, annotated with
   * UI metadata and validation results.
   *
   * Each entry carries:
   * - `disabled` — true when validators/conditions report failures
   * - `reason`   — joined validation messages (shown as tooltip/hint)
   * - `color` / `icon` — taken from the target state's meta
   *
   * Only the first matching transition per event is considered; subsequent
   * transitions for the same event are ignored (see `break`).
   */
  function getAvailableEvents(obj: T, t: ComposerTranslation) {
    function* iterAvailableEvents() {
      for (const [id, event] of Object.entries<SMEvent<StateContent['state']>>(
        events.value
      )) {
        for (const { cond, from, validators } of event.transitions) {
          if (obj.state !== from) continue
          const validation =
            !!obj &&
            validatorsByMachine
              .get(name)
              ?.validate<T>(chain(cond, validators), obj, t)
          const { color, icon } = meta[event.transitions[0]?.to] ?? {}
          yield {
            disabled: Array.isArray(validation),
            color,
            icon,
            id: id as Event,
            name: event.name,
            reason: validation?.join(', ')
          }
          break
        }
      }
    }
    return [...iterAvailableEvents()]
  }

  /**
   * Returns all states that have a `priority` value, sorted ascending by that
   * priority, optionally filtered by `predicate`.
   *
   * States without a `priority` are excluded entirely. Useful for ordered
   * display of significant states (e.g. show ongoing before upcoming, etc).
   */
  function getPriorityStates(
    predicate?: Predicate<ReturnType<typeof getState>>
  ) {
    return sorted(
      filter(
        imap(Object.keys(states.value) as T['state'][], getState),
        (s, i) => !!s.priority && (!predicate || predicate(s, i))
      ),
      (s) => s.priority!
    )
  }

  function getState(state: T['state']) {
    return {
      state,
      ...states.value[state],
      ...meta[state]
    }
  }

  // Transition guards — only relevant when api is provided
  const guards = new DefaultMap<Event | '*', eventGuard<T>[]>(() => [])

  function isGuardTrigger(value?: GuardTrigger): value is GuardTrigger {
    return !!value
  }

  /**
   * Sends a state-machine event for `obj`, checking any registered guards first.
   *
   * - No guards → fires immediately.
   * - Non-blocking guard → shows a confirmation dialog; fires only on confirm.
   * - Blocking guard → shows an info dialog and returns without firing.
   *
   * Handle errors where calling.
   */
  async function sendEvent(obj: T, event: Event, t: ComposerTranslation) {
    const action = () => api.action<Partial<T>>('event', obj.pk, { event })
    const guardQuery = checkGuards(obj, event, t)
    if (!guardQuery) return action()
    const dialog = { title: guardQuery.text, theme: ThemeColor.Warning }
    if (guardQuery.isBlocking) {
      dialogQuery({ ...dialog, no: false, yes: t('ok') })
      return
    }
    if (await dialogQuery(dialog)) return await action()
  }

  function registerGuard(transition: Event, guard: eventGuard<T>) {
    guards.get(transition).push(guard)
  }

  function checkGuards(
    obj: T,
    transition: Event | '*',
    t: ComposerTranslation
  ) {
    const triggeredGuards = filter(
      imap(chain(guards.get('*'), guards.get(transition)), (guard) =>
        guard(obj, t)
      ),
      isGuardTrigger
    )
    // First non-overridable or first triggered
    return (
      first(triggeredGuards, (g) => !!g?.isBlocking) ?? first(triggeredGuards)
    )
  }

  return {
    states,
    checkGuards,
    getAvailableEvents,
    getEventForTarget,
    getPriorityStates,
    getState,
    getStateList,
    sendEvent,
    registerGuard
  }
}
