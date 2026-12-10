import { ComposerTranslation } from 'vue-i18n'

import { isApiError } from '@/utils/restApi'

import { GroupDeleteBlockers, GroupDeleteInfo } from './types'

/**
 * List what keeps a group from being deleted, e.g. "2 proposals posted as the group, 1 delegation".
 */
export function describeBlockers(
  t: ComposerTranslation,
  { proposals, discussion_posts, delegations }: GroupDeleteBlockers
) {
  const reasons: string[] = []
  if (proposals)
    reasons.push(t('meeting.groups.deleteBlockedProposals', proposals))
  if (discussion_posts)
    reasons.push(
      t('meeting.groups.deleteBlockedDiscussionPosts', discussion_posts)
    )
  if (delegations)
    reasons.push(t('meeting.groups.deleteBlockedDelegations', delegations))
  return reasons.join(', ')
}

/**
 * Warn about content that will lose its group, or undefined if there is none.
 */
export function describeDetach(
  t: ComposerTranslation,
  { proposals, discussion_posts }: GroupDeleteInfo['detach']
) {
  const content: string[] = []
  if (proposals) content.push(t('meeting.groups.countProposals', proposals))
  if (discussion_posts)
    content.push(t('meeting.groups.countDiscussionPosts', discussion_posts))
  if (content.length)
    return t('meeting.groups.deleteDetachWarning', {
      content: content.join(', ')
    })
}

export function isBlocked({ blocked }: GroupDeleteInfo) {
  return Object.values(blocked).some(Boolean)
}

/**
 * The server refused deleting a group. Returns what blocked it, or undefined for any other error.
 */
export function getDeleteBlockers(e: unknown): GroupDeleteBlockers | undefined {
  if (!isApiError(e) || e.status !== 400) return
  const data = e.data as { code?: unknown; blocked?: GroupDeleteBlockers }
  if (data?.code === 'group_delete_blocked') return data.blocked
}
