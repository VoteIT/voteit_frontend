import type { Vote } from '@/contentTypes/types'

/**
 * The vote's content was removed after the meeting. The vote still counts as
 * cast, but there's nothing left to show.
 */
export function isClearedVote(vote: Vote) {
  return vote.vote === null && !vote.abstain
}

/**
 * Whether a poll method accepts this many proposals.
 */
export function acceptsProposalCount(
  {
    proposalsMax,
    proposalsMin
  }: { proposalsMax?: number; proposalsMin: number },
  count: number
) {
  return count >= proposalsMin && (!proposalsMax || count <= proposalsMax)
}
