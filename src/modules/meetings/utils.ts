import { MeetingRole } from './types'

export const roleIcons: Record<MeetingRole, string> = {
  [MeetingRole.Participant]: 'mdi-eye',
  [MeetingRole.Moderator]: 'mdi-gavel',
  [MeetingRole.Proposer]: 'mdi-text-box-plus',
  [MeetingRole.Discusser]: 'mdi-comment',
  [MeetingRole.PotentialVoter]: 'mdi-star-outline'
}
export function getMeetingRoleIcon(role: MeetingRole) {
  return roleIcons[role]
}
