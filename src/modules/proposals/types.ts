import { Component } from 'vue'
import { MeetingPlugin } from '../meetings/PluginHandler'
import { Author, Meeting } from '../meetings/types'

export enum ProposalState {
  Published = 'published',
  Retracted = 'retracted',
  Voting = 'voting',
  Approved = 'approved',
  Denied = 'denied',
  Unhandled = 'unhandled'
}

export type Proposal = {
  pk: number
  title: string
  m: number // Meeting primary key
  name: string
  state: ProposalState
  agenda_item: number
  body: string
  created: string
  meeting_group: number | null
  modified: string
  prop_id: string
  shortname: string
  tags: string[]
} & Author

export type RichtextProposal = Proposal & {
  shortname: 'proposal'
}

export type DiffProposal = Proposal & {
  shortname: 'diff_proposal'
  body_diff_brief: string
  paragraph: number
}

/** States shown for a text paragraph; denied, retracted and unhandled are left out */
export const paragraphProposalStates: ReadonlySet<ProposalState> = new Set([
  ProposalState.Published,
  ProposalState.Voting,
  ProposalState.Approved
])

/**
 * A proposal belongs to a paragraph by its tag, not only diff proposals made
 * from it: one tagged by hand (e.g. to move the paragraph) counts as well.
 */
export function isVisibleParagraphProposal(prop: Proposal, tag: string) {
  return prop.tags.includes(tag) && paragraphProposalStates.has(prop.state)
}

export function isProposal(prop?: Proposal): prop is Proposal {
  return !!prop
}
export function isDiffProposal(prop: Proposal): prop is DiffProposal {
  return prop.shortname === 'diff_proposal'
}
export function isRichtextProposal(prop: Proposal): prop is RichtextProposal {
  return prop.shortname === 'proposal'
}

export type PreviewProposal = Omit<Proposal, 'created' | 'pk' | 'shortname'> & {
  /** Editing it, the proposal would get another id, but other content refers to this one */
  prop_id_locked?: boolean
}

export type ProposalButtonMode =
  | 'presentation'
  | 'presentation:personal'
  | 'vote'
  | 'vote:template'
export interface ProposalButtonPlugin extends MeetingPlugin {
  checkActive?(meeting: Meeting, mode?: ProposalButtonMode): boolean
  component: Component<{
    mode?: ProposalButtonMode
    proposal: Proposal
  }>
}
