import { ComposerTranslation } from 'vue-i18n'

import { ElectoralRegister, ErMethod } from './types'

export function hasWeightedVotes({ weights }: ElectoralRegister) {
  return weights.some(({ weight }) => weight !== 1)
}

export function* iterErAttributes(method: ErMethod, t: ComposerTranslation) {
  if (method.handles_active_check)
    yield {
      icon: 'mdi-account-network',
      text: t('electoralRegister.handlesActiveCheck')
    }
  if (method.handles_vote_weight)
    yield {
      icon: 'mdi-account-plus',
      text: t('electoralRegister.handlesVoteWeight')
    }
  if (method.group_votes_active)
    yield {
      icon: 'mdi-account-group',
      text: t('electoralRegister.groupVotesActive')
    }
  if (method.allow_manual)
    yield {
      icon: 'mdi-book-open-variant',
      text: t('electoralRegister.createManual')
    }
  if (method.allow_trigger)
    yield {
      icon: 'mdi-star-check',
      text: t('electoralRegister.triggerWhenever')
    }
}

export interface RegisterDiff {
  added: { user: number; weight: number }[]
  removed: { user: number; weight: number }[]
  changed: { user: number; from: number; to: number }[]
}

/**
 * What changed going from one register to another.
 */
export function diffRegisters(
  from: Pick<ElectoralRegister, 'weights'>,
  to: Pick<ElectoralRegister, 'weights'>
): RegisterDiff {
  const fromWeights = new Map(from.weights.map((w) => [w.user, w.weight]))
  const toWeights = new Map(to.weights.map((w) => [w.user, w.weight]))
  const diff: RegisterDiff = { added: [], removed: [], changed: [] }
  for (const [user, weight] of toWeights) {
    const previous = fromWeights.get(user)
    if (previous === undefined) diff.added.push({ user, weight })
    else if (previous !== weight)
      diff.changed.push({ user, from: previous, to: weight })
  }
  for (const [user, weight] of fromWeights) {
    if (!toWeights.has(user)) diff.removed.push({ user, weight })
  }
  return diff
}
