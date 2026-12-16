import { sorted } from 'itertools'

import { getApiLink } from '@/utils/restApi'
import { registerValidator } from '@/composables/useStateMachine'
import { createAtBoot } from '@/plugins/pinia'

import { agendaItemType } from '../agendas/contentTypes'
import { meetingExportPlugins } from '../exportImport/registry'
import { meetingType } from '../meetings/contentTypes'
import { plenarySuggestions } from '../plenary/registry'

import useTextDocuments from './useTextDocuments'
import { Proposal } from './types'
import { isUnresolved } from './utils'
import { proposalTypeRegistry } from './registry'
import AddProposalModal from './AddProposalModal.vue'
import AddTextProposalModal from './AddTextProposalModal.vue'
import useProposalStore from './useProposalStore'
import * as rules from './rules'

function getDownloadFormat(meeting: number, format: 'csv' | 'json') {
  return {
    format,
    url: getApiLink(`export-proposals/${meeting}/${format}/`)
  }
}

meetingExportPlugins.register({
  id: 'proposals',
  getExports(meetingId) {
    return [
      {
        formats: [
          getDownloadFormat(meetingId, 'csv'),
          getDownloadFormat(meetingId, 'json')
        ]
      }
    ]
  },
  getTitle(t) {
    return t('proposal.proposals')
  }
})

agendaItemType.sm.registerGuard('close', (obj, t) => {
  if (useProposalStore().anyAiProposal(obj.pk, isUnresolved))
    return { text: t('proposal.agendaItemHasUnresolved') }
})

meetingType.sm.registerGuard('close', (meeting, t) => {
  if (
    useProposalStore().anyProposal((p) => p.m === meeting.pk && isUnresolved(p))
  )
    return { text: t('proposal.meetingHasUnresolved') }
})

function getFirstTagProposalCount(proposals: Proposal[]) {
  const { aiProposalTexts } = useTextDocuments(proposals[0].agenda_item)
  const tags = aiProposalTexts.value.flatMap((doc) =>
    doc.paragraphs.map((p) => p.tag)
  )
  for (const tag of tags) {
    const count = proposals.filter((p) => p.tags.includes(tag)).length
    if (count) return { tag, count }
  }
}

plenarySuggestions.register({
  getTags(proposals) {
    const suggestion = getFirstTagProposalCount(proposals)
    return suggestion ? [suggestion] : []
  },
  getTitle(t) {
    return t('plenary.nextParagraph')
  },
  style: '--tag-scale: 1.4'
})

plenarySuggestions.register({
  getTags(proposals) {
    const textSuggested = getFirstTagProposalCount(proposals)?.tag
    const propIdTags = new Set(proposals.map((p) => p.prop_id))
    const otherTags = new Set(
      proposals
        .flatMap((p) => p.tags)
        .filter((tag) => tag !== textSuggested && !propIdTags.has(tag))
    )
    return sorted(
      [...otherTags].map((tag) => ({
        tag,
        count: proposals.filter((p) => p.tags.includes(tag)).length
      })),
      (p) => p.tag
    )
  },
  getTitle(t) {
    return t('plenary.otherTags')
  }
})

proposalTypeRegistry.register('proposal', {
  editComponent: AddProposalModal
})
proposalTypeRegistry.register('diff_proposal', {
  editComponent: AddTextProposalModal
})

const MACHINE = 'ProposalStateMachine'
registerValidator(
  MACHINE,
  'has_change_permission',
  (prop, t) => rules.canChangeProposal(prop) || t('proposal.cantChange')
)
registerValidator(
  MACHINE,
  'has_retract_permission',
  (prop, t) => rules.canRetractProposal(prop) || t('proposal.cantRetract')
)

// They listen to content types
createAtBoot(useProposalStore)
