import router from '@/router'
import { createAtBoot } from '@/plugins/pinia'
import { meetingNavPlugins, meetingSettingsPlugins } from '../meetings/registry'
import { Meeting } from '../meetings/types'
import useMeetingComponent from '../meetings/useMeetingComponent'
import { proposalButtonPlugins } from '../proposals/registry'

import ControlPanel from './ControlPanel.vue'
import ProposalNoteButton from './ProposalNoteButton.vue'
import PersonalNotesView from './PersonalNotesView.vue'
import useNotesStore from './useNotesStore'

const COMPONENT_ID = 'notes'

function checkActive(meeting: Meeting) {
  return useMeetingComponent(meeting.pk, COMPONENT_ID).componentActive.value
}

meetingSettingsPlugins.register({
  id: COMPONENT_ID,
  icon: 'mdi-note-plus',
  quickComponent: ControlPanel,
  getTitle(t) {
    return t('notes.title', 2)
  }
})

proposalButtonPlugins.register({
  id: COMPONENT_ID,
  checkActive(meeting, mode) {
    return mode !== 'presentation' && checkActive(meeting)
  },
  component: ProposalNoteButton
})

meetingNavPlugins.register({
  id: COMPONENT_ID,
  checkActive,
  *iterItems({ menu, t }) {
    if (menu !== 'meeting') return
    yield {
      icons: ['mdi-note-edit'],
      title: t('notes.personal', 2),
      to: { name: 'notes:list' }
    }
  }
})

router.addRoute('MeetingRouterView', {
  name: 'notes:list',
  path: 'notes',
  component: PersonalNotesView,
  props: (route) => ({ meetingId: Number(route.params.id) })
})

// They listen to content types
createAtBoot(useNotesStore)
