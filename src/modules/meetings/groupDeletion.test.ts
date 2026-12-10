import { describe, expect, test } from 'vitest'
import { ComposerTranslation } from 'vue-i18n'

import { ApiError } from '@/utils/restApi'

import {
  describeBlockers,
  describeDetach,
  getDeleteBlockers,
  isBlocked
} from './groupDeletion'

const t = ((key: string, arg?: unknown) =>
  arg === undefined
    ? key
    : `${key}:${JSON.stringify(arg)}`) as ComposerTranslation

const none = { proposals: 0, discussion_posts: 0, delegations: 0 }

describe('describeBlockers', () => {
  test('lists only what blocks', () => {
    expect(describeBlockers(t, { ...none, proposals: 2, delegations: 1 })).toBe(
      'meeting.groups.deleteBlockedProposals:2, meeting.groups.deleteBlockedDelegations:1'
    )
  })
})

describe('describeDetach', () => {
  test('nothing to detach', () => {
    expect(describeDetach(t, { proposals: 0, discussion_posts: 0 })).toBe(
      undefined
    )
  })

  test('proposals and posts', () => {
    expect(describeDetach(t, { proposals: 1, discussion_posts: 3 })).toBe(
      'meeting.groups.deleteDetachWarning:{"content":"meeting.groups.countProposals:1, meeting.groups.countDiscussionPosts:3"}'
    )
  })
})

describe('isBlocked', () => {
  test.each([
    [none, false],
    [{ ...none, discussion_posts: 1 }, true]
  ])('%o is %s', (blocked, expected) => {
    expect(
      isBlocked({ blocked, detach: { proposals: 5, discussion_posts: 5 } })
    ).toBe(expected)
  })
})

describe('getDeleteBlockers', () => {
  const blocked = { ...none, proposals: 1 }

  test('blocked delete', () => {
    const e = new ApiError(
      400,
      { code: 'group_delete_blocked', detail: '', blocked },
      new Headers(),
      ''
    )
    expect(getDeleteBlockers(e)).toEqual(blocked)
  })

  test.each([
    ['other validation error', new ApiError(400, ['Nope'], new Headers(), '')],
    [
      'other status',
      new ApiError(403, { code: 'group_delete_blocked' }, new Headers(), '')
    ],
    ['not an API error', new Error('boom')]
  ])('%s', (_, e) => {
    expect(getDeleteBlockers(e)).toBe(undefined)
  })
})
