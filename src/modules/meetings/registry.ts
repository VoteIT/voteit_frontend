import { Component } from 'vue'
import { ComposerTranslation } from 'vue-i18n'

import { MenuItem, TreeMenuLink } from '@/utils/types'
import { RoleMatrixColumn } from '@/components/types'

import PluginHandler from './PluginHandler'
import type { MeetingPlugin } from './PluginHandler'
import type { Meeting, MeetingGroupColumn } from './types'

interface MeetingBubblePlugin extends MeetingPlugin {
  component: Component<{ meetingId: number }>
  icon: string
  order: number
  requireAttention: boolean | ((meeting?: Meeting) => boolean)
  openOnAppear?: boolean
}

type PanelComponent = Component<{ meetingId: number }>

interface SettingsTab {
  id: string
  title: string
  component: PanelComponent
  icon?: string
  disabled?: boolean
}

/**
 * A panel that turns a meeting component on and off has the component's name
 * as id. It then requires attention when the dialect requires that component
 * and it's turned off.
 */
interface SettingsPlugin extends MeetingPlugin {
  component?: PanelComponent
  quickComponent?: PanelComponent
  icon: string
  route?: {
    name: string
    params?: Record<string, string | number>
  }
  checkAdvanced?: (meeting: Meeting) => boolean
  isConfigured?(meeting: Meeting): boolean
  isDisabled?(meeting: Meeting): boolean
  getDescription?(t: ComposerTranslation, meetingId: number): string
  getTabs?(meeting: Meeting, t: ComposerTranslation): SettingsTab[]
  getTitle(t: ComposerTranslation): string
  /**
   * Whether the panel requires attention. Reads what's in store, so it may be
   * called from a computed. Without it, a meeting component panel requires
   * attention when the dialect requires the component and it's turned off.
   */
  requiresAttention?(meeting: Meeting): boolean
}

interface MeetingSlotPlugin extends MeetingPlugin {
  slot: 'appendMenu' | 'presenceMain' | 'appendUserMenu'
  component: Component
}

type MeetingRolePlugin = MeetingPlugin & {
  transform(columns: RoleMatrixColumn[], meeting: Meeting): RoleMatrixColumn[]
  contentType: string
}
type MeetingGroupTablePlugin = MeetingPlugin & {
  transform(
    columns: MeetingGroupColumn[],
    meeting: Meeting
  ): MeetingGroupColumn[]
}

export interface MeetingMenuPlugin extends MeetingPlugin {
  getItems(context: {
    meeting: Meeting
    menu: string
    t: ComposerTranslation
  }): MenuItem[]
}

export interface MeetingNavPlugin extends MeetingPlugin {
  iterItems(context: {
    meeting: Meeting
    menu: string
    t: ComposerTranslation
  }): Generator<TreeMenuLink>
}

export const meetingSettingsPlugins = new PluginHandler<SettingsPlugin>()
export const meetingSlotPlugins = new PluginHandler<MeetingSlotPlugin>()
export const meetingRolePlugins = new PluginHandler<MeetingRolePlugin>()
export const meetingGroupTablePlugins =
  new PluginHandler<MeetingGroupTablePlugin>()
export const meetingBubblePlugins = new PluginHandler<MeetingBubblePlugin>()
export const meetingMenuPlugins = new PluginHandler<MeetingMenuPlugin>()
export const meetingNavPlugins = new PluginHandler<MeetingNavPlugin>()
