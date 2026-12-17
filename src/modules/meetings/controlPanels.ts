import AccessPolicies from './accessPolicies/ControlPanel.vue'
import APQuick from './accessPolicies/QuickPanel.vue'
import ElectoralRegisters from './electoralRegisters/ControlPanel.vue'
import ERQuick from './electoralRegisters/QuickPanel.vue'
import DialectQuick from './dialects/QuickPanel.vue'
import DialectControlPanel from './dialects/ControlPanel.vue'
import {
  accessPoliciesLoaded,
  hasActiveAccessPolicy
} from './accessPolicies/useAccessPolicies'
import { meetingSettingsPlugins } from './registry'

meetingSettingsPlugins.register({
  id: 'dialect',
  component: DialectControlPanel,
  quickComponent: DialectQuick,
  icon: 'mdi-brush-variant',
  checkAdvanced(meeting) {
    return !meeting.dialect
  },
  getTitle(t) {
    return t('meeting.dialect')
  }
})

meetingSettingsPlugins.register({
  id: 'aps',
  component: AccessPolicies,
  quickComponent: APQuick,
  icon: 'mdi-key',
  getTitle(t) {
    return t('accessPolicy.plural')
  },
  requiresAttention(meeting) {
    // Don't warn until we know which policies the meeting has
    return (
      accessPoliciesLoaded(meeting.pk) &&
      meeting.visible_in_lists &&
      !hasActiveAccessPolicy(meeting.pk)
    )
  }
})

meetingSettingsPlugins.register({
  id: 'ers',
  component: ElectoralRegisters,
  quickComponent: ERQuick,
  icon: 'mdi-vote',
  getTitle(t) {
    return t('electoralRegister.plural')
  }
})
