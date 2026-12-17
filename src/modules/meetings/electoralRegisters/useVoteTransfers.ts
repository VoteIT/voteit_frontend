import { filter } from 'itertools'
import { computed, MaybeRefOrGetter, shallowReactive, toValue } from 'vue'

import { voteTransferType } from '../contentTypes'
import { GroupMembership, IVoteTransfer } from '../types'
import useMeetingGroups from '../useMeetingGroups'

const voteTransfers = shallowReactive(new Map<number, IVoteTransfer>())

voteTransferType.updateMap(voteTransfers, {
  participants: 'meeting',
  moderators: 'meeting'
})

export default function useVoteTransfers(meeting: MaybeRefOrGetter<number>) {
  const transfers = computed(() => {
    const m = toValue(meeting)
    return filter(voteTransfers.values(), (vt) => vt.meeting === m)
  })

  const { allGroupMembers, groupRoles } = useMeetingGroups(meeting)

  const roleIds = computed(
    () =>
      ({
        main: groupRoles.value.find((r) => r.role_id === 'main')?.pk,
        subst: groupRoles.value.find((r) => r.role_id === 'substitute')?.pk
      }) as const
  )

  type RoleMembership = GroupMembership & { role: number }

  function hasMainRole(gm: GroupMembership): gm is RoleMembership {
    return gm.role === roleIds.value.main
  }

  function hasSubstRole(gm: GroupMembership): gm is RoleMembership {
    return gm.role === roleIds.value.subst
  }

  function hasVoteRole(gm: GroupMembership): gm is RoleMembership {
    return hasMainRole(gm) || hasSubstRole(gm)
  }

  const freeTargetUsers = computed(() => {
    const targets = new Set(transfers.value.map((t) => t.target))
    const mainUsers = new Set(
      allGroupMembers.value.filter(hasMainRole).map((gm) => gm.user)
    )
    return new Set(
      allGroupMembers.value
        .filter(
          (gm) =>
            hasSubstRole(gm) && !mainUsers.has(gm.user) && !targets.has(gm.user)
        )
        .map((gm) => gm.user)
    )
  })

  function canRecieveVote(user: number) {
    return freeTargetUsers.value.has(user)
  }

  /**
   * Use this to get vote transfers for a particular group, based on main and substitute roles in that group.
   */
  function getForUsers(sources: number[], targets: number[]) {
    return transfers.value.filter(
      ({ source, target }) =>
        sources.includes(source) && targets.includes(target)
    )
  }

  /**
   * API to transfer vote
   */
  const api = {
    add(source: number, target: number) {
      return voteTransferType.api.add({
        meeting: toValue(meeting),
        source,
        target
      })
    },
    delete(vt: number) {
      return voteTransferType.api.delete(vt)
    },
    update(vt: number, target: number) {
      return voteTransferType.api.patch(vt, { target })
    }
  }

  return {
    api,
    voteTransfers: transfers,
    canRecieveVote,
    getForUsers,
    hasMainRole,
    hasSubstRole,
    hasVoteRole
  }
}
