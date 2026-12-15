import { Proposal, ProposalState } from './types'

export const UNRESOLVED_STATES = [
  ProposalState.Published,
  ProposalState.Voting
] as Readonly<ProposalState[]>

export const PROPOSAL_STATE_ORDER = [
  ProposalState.Approved,
  ProposalState.Denied,
  ProposalState.Voting,
  ProposalState.Published,
  ProposalState.Unhandled,
  ProposalState.Retracted
] as const

/** Max proposals per preview or bulk-create request. Same limit as the server. */
export const MAX_BULK_PROPOSALS = 20

/** Proposals in these states may be added to a poll. Same rule as the server. */
export const POLLABLE_STATES: ReadonlySet<ProposalState> = new Set([
  ProposalState.Published,
  ProposalState.Voting,
  ProposalState.Approved,
  ProposalState.Denied
])

export function isPollable(p: Proposal) {
  return POLLABLE_STATES.has(p.state)
}
