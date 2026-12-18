<script lang="ts" setup>
import { computed, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogQuery } from '@/utils'
import { openModal } from '@/utils/modal'
import { ThemeColor } from '@/utils/types'
import Tag from '@/components/Tag.vue'
import useErrorHandler from '@/composables/useErrorHandler'

import useAgendaStore from '../agendas/useAgendaStore'

import { ProposalText, proposalTextType } from './contentTypes'
import EditTextDocumentModal from './EditProposalTextModal.vue'
import AddTextProposalModal from './AddTextProposalModal.vue'
import ParagraphProposalsDialog from './ParagraphProposalsDialog.vue'
import { isVisibleParagraphProposal } from './types'
import useProposalStore from './useProposalStore'
import { canChangeDocument, canDeleteDocument, canAddProposal } from './rules'

const props = defineProps<{
  document: ProposalText
}>()

const { t } = useI18n()
const { handled } = useErrorHandler({ target: 'dialog' })

const { countAiProposals } = useProposalStore()
const { getAgendaItem } = useAgendaStore()

const perms = computed(() => {
  const ai = getAgendaItem(props.document.agenda_item)
  return {
    change: canChangeDocument(props.document),
    delete: canDeleteDocument(props.document),
    addProposal: !!ai && canAddProposal(ai)
  }
})

const proposalCount = computed(() => {
  const mapping: Record<string, number> = {}
  for (const p of props.document.paragraphs) {
    mapping[p.tag] = countAiProposals(props.document.agenda_item, (prop) =>
      isVisibleParagraphProposal(prop, p.tag)
    )
  }
  return mapping
})

/** Paragraphs that have visible proposals, in document order */
const changedParagraphs = computed(() =>
  props.document.paragraphs.filter((p) => proposalCount.value[p.tag])
)
const changedPks = computed(
  () => new Set(changedParagraphs.value.map((p) => p.pk))
)
const dialogParagraph = shallowRef<number>()

function editDocument() {
  openModal({
    title: t('proposal.textModify'),
    component: EditTextDocumentModal,
    props: { data: props.document }
  })
}
async function deleteDocument() {
  if (
    await dialogQuery({
      title: t('proposal.textDeleteConfirm'),
      theme: ThemeColor.Warning
    })
  )
    await handled(() => proposalTextType.api.delete(props.document.pk))
}
</script>

<template>
  <article class="proposal-text">
    <header class="d-flex align-center mb-2">
      <h2 class="flex-grow-1">{{ document.title }}</h2>
      <v-btn
        v-if="perms.change"
        :aria-label="$t('proposal.textModify')"
        icon="mdi-pencil"
        size="small"
        :title="$t('proposal.textModify')"
        variant="text"
        @click="editDocument"
      />
      <v-btn
        v-if="perms.delete"
        :aria-label="$t('content.delete')"
        color="warning"
        icon="mdi-delete"
        size="small"
        :title="$t('content.delete')"
        variant="text"
        @click="deleteDocument"
      />
    </header>
    <v-sheet border class="py-2" rounded>
      <section
        v-for="p in document.paragraphs"
        :key="p.pk"
        class="paragraph d-flex flex-column flex-md-row px-4 px-md-6 py-3"
      >
        <p class="proposal-text-paragraph flex-grow-1">{{ p.body }}</p>
        <div
          class="paragraph-actions d-flex flex-row flex-md-column flex-wrap align-center align-md-start ga-2"
        >
          <Tag :name="p.tag" />
          <AddTextProposalModal v-if="perms.addProposal" :paragraph="p">
            <template #activator="{ props }">
              <v-btn
                color="primary"
                prepend-icon="mdi-text-box-plus-outline"
                size="small"
                :text="$t('proposal.change')"
                variant="tonal"
                v-bind="props"
              />
            </template>
          </AddTextProposalModal>
          <v-btn
            v-if="changedPks.has(p.pk)"
            prepend-icon="mdi-text-box-search-outline"
            size="small"
            :text="$t('proposal.proposalCount', proposalCount[p.tag])"
            variant="tonal"
            @click="dialogParagraph = p.pk"
          />
        </div>
      </section>
    </v-sheet>
    <ParagraphProposalsDialog
      v-model="dialogParagraph"
      :document="document"
      :paragraphs="changedParagraphs"
    />
  </article>
</template>

<style lang="sass" scoped>
.proposal-text
  max-width: 1100px
  margin-inline: auto
.paragraph
  gap: 8px 32px
  // Ties a paragraph to its actions in the margin
  &:hover,
  &:focus-within
    background-color: rgba(var(--v-theme-primary), .04)
  .proposal-text-paragraph
    min-width: 0
    line-height: 1.6
.paragraph-actions
  flex: 0 0 auto
  @media (min-width: 960px)
    width: 190px
</style>

<style lang="sass">
.proposal-text-paragraph
  white-space: pre-line

  .text-diff-removed
    color: rgb(var(--v-theme-warning))
    text-decoration: line-through
    font-weight: 700
  .text-diff-added
    color: rgb(var(--v-theme-success))
    font-weight: 700
    text-decoration: underline
</style>
