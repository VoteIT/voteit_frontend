import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { socket } from '@/socket'
import type { IChannelsMessage } from '@/socket/types'
import { ContextRole, ContextRoleDefinition } from '@/composables/types'
import useContextRoles from '@/composables/useContextRoles'
import useStateMachine from '@/composables/useStateMachine'

import { IUser } from '@/modules/organisations/types'
import useUserDetails from '@/modules/organisations/useUserDetails'

import ContentAPI from './ContentAPI'
import { ConditionalWorkflowStates } from './types'
import contentCleanup, { ChannelMap } from './contentCleanup'

type MethodHandler<T> = (item: T) => void

interface IContentType<
  T extends { pk?: number; state?: string },
  Role extends string = never
> {
  name: string // Content type name in channels
  restEndpoint?: string
  roles?: {
    definitions: Record<Role, ContextRoleDefinition>
    endpoint: string
  }
  states?: ConditionalWorkflowStates<T>
}

/**
 * Basic content type, providing a unified access to rest and socket api.
 * Used for content that has no state.
 */
export class BaseContentType<T extends {}, Role extends string = never> {
  protected readonly contentType: IContentType<T, Role>
  private methodHandlers = new Map<string, Set<MethodHandler<any>>>()
  private _api?: ContentAPI<T>

  constructor(contentType: IContentType<T, Role>) {
    this.contentType = contentType
  }

  public get name() {
    return this.contentType.name
  }

  private handleMessage({ action, payload }: IChannelsMessage) {
    const handlers = this.methodHandlers.get(action)
    if (handlers) for (const handler of handlers) handler(payload)
    else if (import.meta.env.DEV)
      console.warn(`No handler for '${this.name}.${action}', message dropped`)
  }

  /**
   * Listen to an action of this content type. Every handler registered for
   * the action is called.
   *
   * Register before the socket connects: at import time, or in the setup of a
   * store created at boot (see createAtBoot). A message that comes before
   * anyone listens is dropped. To react in a component, have the module turn
   * the message into a TypedEvent, and listen to that.
   */
  public on<LT = T>(method: string, fn: MethodHandler<LT>) {
    if (import.meta.env.DEV && socket.readyState !== undefined)
      console.warn(
        `Handler for '${this.name}.${method}' registered after the socket connected: messages before it were dropped`
      )
    // A content type only used for its REST api never listens
    if (!this.methodHandlers.size)
      socket.registerTypeHandler(this.name, this.handleMessage.bind(this))
    let handlers = this.methodHandlers.get(method)
    if (!handlers) {
      handlers = new Set()
      this.methodHandlers.set(method, handlers)
    }
    handlers.add(fn)
    return this
  }

  /** Called with the whole object whenever one is created or updated */
  public onChanged(fn: MethodHandler<T>) {
    return this.on('changed', fn)
  }

  /** Called with the pk of an object that was deleted */
  public onDeleted(fn: MethodHandler<{ pk: number }>) {
    return this.on('deleted', fn)
  }

  private getContentApi() {
    if (!this.contentType.restEndpoint)
      throw new Error(
        `Content Api not configured for Content Type ${this.name}`
      )
    return new ContentAPI<T>(this.contentType.restEndpoint)
  }

  public get api() {
    // Cache an api instance with default settings
    if (!this._api) this._api = this.getContentApi()
    return this._api
  }
}

/**
 * Default content type, providing a unified access to rest and socket api, workflow states and possibly roles.
 * Used for content that has pk and possibly state.
 */
export default class ContentType<
  T extends { pk: number; state?: string },
  Event extends string = string,
  Role extends string = string
> extends BaseContentType<T, Role> {
  private rolesAvailable?: ContextRole<Role>[]
  private _sm?: ReturnType<typeof useStateMachine<T & { state: string }, Event>>
  private _rolesApi?: ContentAPI<{
    pk: number
    user: IUser
    assigned: Role[]
  }>

  private get roles() {
    return this.contentType.roles?.definitions
  }

  public get rolesApi() {
    // Cache an api instance with default settings
    if (!this.contentType.roles) throw new Error('ContentType has no roles')
    if (!this._rolesApi)
      this._rolesApi = new ContentAPI(this.contentType.roles.endpoint)
    return this._rolesApi
  }

  public getRole(role: Role): ContextRoleDefinition {
    if (!this.roles) throw new Error('No role definitions available')
    return this.roles[role]
  }

  /**
   * Select items for all roles, in the order they're defined
   */
  public useRoleItems(icons?: Record<Role, string>) {
    const roles = this.roles
    if (!roles) throw new Error('No role definitions available')
    const { t } = useI18n()
    return computed(() =>
      (Object.keys(roles) as Role[]).map((value) => ({
        value,
        title: roles[value].translateName(t),
        props: icons && { prependIcon: icons[value] }
      }))
    )
  }

  /**
   * Translated role names by role, in the order they're defined
   */
  public useRoleLabels() {
    const roles = this.roles
    if (!roles) throw new Error('No role definitions available')
    const { t } = useI18n()
    return computed(
      () =>
        Object.fromEntries(
          (Object.keys(roles) as Role[]).map((role) => [
            role,
            roles[role].translateName(t)
          ])
        ) as Record<Role, string>
    )
  }

  public updateMap(map: Map<number, T>, channelMap?: ChannelMap<T>) {
    if (channelMap) {
      contentCleanup.register(map, channelMap)
    }
    return this.onChanged((item) => map.set(item.pk, item)).onDeleted((item) =>
      map.delete(item.pk)
    )
  }

  /**
   * Cached state machine for this content type.
   */
  public get sm() {
    if (!this.contentType.states)
      throw new Error(
        `Content type ${this.name} has no registered state machine`
      )
    if (!this._sm)
      this._sm = useStateMachine<T & { state: string }, Event>(
        this.contentType.states.name,
        this.contentType.states.meta,
        this.api as ContentAPI<T & { state: string }, number>
      )
    return this._sm
  }

  public useContextRoles() {
    this.assertHasRoles()
    return useContextRoles<Role>(this.contentType.name)
  }

  // Moved from Channel

  private assertHasRoles(): void {
    if (!this.roles)
      throw new Error(
        `Content Type ${this.name} is not configured to have context roles.`
      )
  }

  public async getAvailableRoles(): Promise<ContextRole<Role>[]> {
    this.assertHasRoles()
    if (this.rolesAvailable) return this.rolesAvailable
    const data = await this.rolesApi.listAction<ContextRole<Role>[]>(
      'available',
      undefined,
      { method: 'get' }
    )
    this.rolesAvailable = data
    return data
  }

  public async fetchRoles(pk: number, users?: number[], signal?: AbortSignal) {
    const { setUser } = useUserDetails()
    const { set } = this.useContextRoles()
    const query = {
      context: pk,
      // The backend's "in" filters take one comma-separated value
      user_id_in: users?.join(',')
    }
    const data = await this.rolesApi.list(query, { signal })
    for (const { user, assigned } of data) {
      set(pk, user.pk, assigned)
      setUser(user)
    }
  }

  public addRoles(pk: number, user: number, ...roles: string[]) {
    return this.rolesApi.listAction('add', {
      [this.name]: pk,
      user,
      roles
    })
  }

  public removeRoles(pk: number, user: number, ...roles: string[]) {
    return this.rolesApi.listAction('remove', {
      [this.name]: pk,
      user,
      roles
    })
  }
}
