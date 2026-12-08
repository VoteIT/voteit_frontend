<script lang="ts" setup generic="T extends Proposal">
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { dialogAlert, dialogQuery, stripHTML } from '@/utils'
import { isApiError, parseRestError } from '@/utils/restApi'
import useErrorHandler from '@/composables/useErrorHandler'
import DefaultDialog from '@/components/DefaultDialog.vue'
import RichtextEditor from '@/components/RichtextEditor.vue'
import TagEdit from '@/components/TagEdit.vue'

import useAgendaItem from '../agendas/useAgendaItem'
import useMeetingId from '../meetings/useMeetingId'
import PostAs from '../meetings/PostAs.vue'
import useMeetingGroups from '../meetings/useMeetingGroups'
import type { Author } from '../meetings/types'

import { MAX_BULK_PROPOSALS } from './constants'
import { proposalType } from './contentTypes'
import type { PreviewProposal, Proposal } from './types'
import ProposalCard from './ProposalCard.vue'
import { getExtraTags, getParagraphs, isApproveDenyProposal } from './utils'
import { RestError } from '@/utils/types'

const previewDelay = 500 // Wait 1 s before preview
let previewTimeout: ReturnType<typeof setTimeout>
/** Only the latest preview request may update previews */
let previewSeq = 0

interface Props {
  extra?: Partial<T>
  modelValue?: string
  proposal?: T
  shortname?: string
}
const props = withDefaults(defineProps<Props>(), {
  extra() {
    return {}
  },
  modelValue: '',
  shortname: 'proposal'
})

const emit = defineEmits<{
  (e: 'reset'): void
}>()

const { t } = useI18n()
const { agendaId } = useAgendaItem()
const { canPostAs } = useMeetingGroups(useMeetingId())
const { handled, handleRestError } = useErrorHandler({ target: 'dialog' })

const body = shallowRef(props.proposal ? props.proposal.body : props.modelValue)
function getInitialExtraTags() {
  return props.proposal ? getExtraTags(props.proposal) : []
}
const extraTags = shallowRef(getInitialExtraTags())

const author = shallowRef<Author | undefined>(
  props.proposal &&
    ({
      as_group: props.proposal.as_group,
      author: props.proposal.author,
      meeting_group: props.proposal.meeting_group
    } as Author)
)

function getPatchData(): Partial<Proposal> {
  return {
    body: body.value,
    ...(author.value || {}),
    tags: extraTags.value
  }
}

function getCreateData(paragraph?: string) {
  const data = {
    shortname: props.shortname,
    agenda_item: agendaId.value,
    ...props.extra,
    ...getPatchData()
  } as Partial<Proposal>
  if (paragraph !== undefined) data.body = paragraph
  // Previewing an edit: the server tells if the proposal can keep its id
  if (props.proposal) data.pk = props.proposal.pk
  return data
}

/**
 * Multiple paragraphs in a new plain proposal may be several proposals,
 * which the user can choose to post separately.
 */
const isNewPlainProposal = computed(
  () => !props.proposal && props.shortname === 'proposal'
)
const paragraphs = computed(() => getParagraphs(body.value))
const isMultiParagraph = computed(
  () => isNewPlainProposal.value && paragraphs.value.length > 1
)
const splitParagraphs = shallowRef(false)
const isSplit = computed(() => isMultiParagraph.value && splitParagraphs.value)
/** Bodies to post: one per paragraph when splitting */
function getBodies() {
  return isSplit.value ? paragraphs.value : [body.value]
}

/** Bulk endpoints accept a limited number of proposals */
const tooMany = computed(() => getBodies().length > MAX_BULK_PROPOSALS)

/**
 * Bulk endpoints respond with one error object per proposal, in order.
 * Flatten them to messages, numbered by paragraph when there are several.
 */
function getBulkErrorMessages(e: unknown): string[] | undefined {
  if (!isApiError(e) || !Array.isArray(e.data)) return
  const items = e.data as unknown[]
  if (!items.every((item) => item && typeof item === 'object')) return
  return items.flatMap((item, index) =>
    Object.values(item as Record<string, unknown>)
      .flat()
      .map((msg) => (typeof msg === 'string' ? msg : JSON.stringify(msg)))
      .map((error) =>
        items.length > 1
          ? t('proposal.paragraphError', { n: index + 1, error })
          : error
      )
  )
}

function parseBulkError(e: unknown): RestError<Proposal> {
  const messages = getBulkErrorMessages(e)
  if (messages) return { non_field_errors: messages }
  return parseRestError(e)
}

/**
 * A preview with created, pk and shortname filled in, to show it as a proposal.
 * Built from Proposal: Omit in PreviewProposal flattens the author union.
 */
type ShownPreview = Proposal & Pick<PreviewProposal, 'prop_id_locked'>
const previewing = shallowRef(false)
const proposalPreviews = shallowRef<ShownPreview[]>([])
/** Editing: a new author would give it another id, but other content refers to this one */
const propIdLocked = computed(() =>
  proposalPreviews.value.some((p) => p.prop_id_locked)
)
const errors = shallowRef<RestError<Proposal>>({})
const errorText = computed(() => {
  if (tooMany.value)
    return t('proposal.tooManyProposals', { max: MAX_BULK_PROPOSALS })
  const errs = errors.value.body ?? errors.value.non_field_errors
  if (!errs) return
  return errs.join(', ')
})
async function preview() {
  const seq = ++previewSeq
  clearTimeout(previewTimeout)
  errors.value = {}
  if (!stripHTML(body.value) || tooMany.value) {
    proposalPreviews.value = []
    previewing.value = false
    return
  }
  previewing.value = true
  try {
    const previews = await proposalType.api.listAction<PreviewProposal[]>(
      'preview',
      getBodies().map(getCreateData)
    )
    if (seq !== previewSeq) return
    proposalPreviews.value = previews.map(
      (data) =>
        ({
          ...data,
          created: new Date().toISOString(),
          pk: 0,
          shortname: props.shortname
        }) as ShownPreview
    )
  } catch (e) {
    if (seq !== previewSeq) return
    proposalPreviews.value = []
    errors.value = parseBulkError(e)
  }
  previewing.value = false
}

const saving = shallowRef(false)
const done = shallowRef(false)
async function saveProposal() {
  saving.value = true
  if (props.proposal) {
    await handled(async () => {
      await proposalType.api.patch(props.proposal!.pk, getPatchData())
      done.value = true
    })
    saving.value = false
    return
  }
  const pending = getBodies()
  if (
    isNewPlainProposal.value &&
    pending.some(isApproveDenyProposal) &&
    !(await dialogQuery(t('proposal.approveDenyConfirm')))
  ) {
    saving.value = false
    return
  }
  try {
    // All or nothing, in order
    await proposalType.api.listAction<Proposal[]>(
      'bulk-create',
      pending.map(getCreateData)
    )
    done.value = true
  } catch (e) {
    const messages = getBulkErrorMessages(e)
    if (messages) dialogAlert(messages.join('\n'))
    else handleRestError(e)
  }
  saving.value = false
}

function setPreviewTimeout() {
  clearTimeout(previewTimeout)
  // Invalidate any preview in flight, and block publishing until the next one
  previewSeq++
  if (!stripHTML(body.value) || tooMany.value) {
    preview()
    return
  }
  previewing.value = true
  previewTimeout = setTimeout(preview, previewDelay)
}

watch(author, preview)
watch(body, setPreviewTimeout)
watch(extraTags, preview)
watch(isSplit, preview)
watch(
  () => props.modelValue,
  (value) => {
    // React when used as subcomponent, i.e. in AddTextProposalModal
    body.value = value
  }
)

/**
 * Control modal closing
 */
const closable = computed(
  () => done.value || (!proposalPreviews.value.length && !previewing.value)
)

function resetContent() {
  clearTimeout(previewTimeout)
  previewSeq++
  previewing.value = false
  done.value = false
  extraTags.value = getInitialExtraTags()
  body.value = props.proposal?.body ?? ''
  splitParagraphs.value = false
  proposalPreviews.value = []
  emit('reset')
}
</script>

<template>
  <DefaultDialog
    color="background"
    :persistent="!closable"
    :title="proposal ? $t('proposal.edit') : $t('proposal.publish')"
    @close="resetContent"
  >
    <template #activator="attrs">
      <slot name="activator" v-bind="attrs"></slot>
    </template>
    <template #default="{ close }">
      <div class="d-flex flex-column">
        <v-expand-transition>
          <form @submit.prevent="preview" v-show="!done">
            <slot name="editor">
              <RichtextEditor
                v-model="body"
                class="proposal-editor"
                :placeholder="$t('proposal.postPlaceholder')"
              />
            </slot>
            <TagEdit v-model="extraTags" />
            <v-expand-transition>
              <v-checkbox
                v-if="isMultiParagraph"
                v-model="splitParagraphs"
                hide-details
                :label="$t('proposal.splitParagraphs')"
              />
            </v-expand-transition>
            <div class="d-flex flex-column flex-md-row">
              <PostAs v-if="canPostAs" v-model="author" />
              <v-spacer />
              <slot name="actions"></slot>
            </div>
            <v-expand-transition>
              <v-alert
                v-if="proposal && propIdLocked"
                class="mt-2"
                density="compact"
                type="info"
                variant="tonal"
                :text="$t('proposal.propIdKept', { propId: proposal.prop_id })"
              />
            </v-expand-transition>
          </form>
        </v-expand-transition>
        <v-expand-transition>
          <div v-if="!proposalPreviews.length">
            <p v-if="errorText" class="my-6 text-center text-error">
              {{ errorText }}
            </p>
            <p class="text-center my-6" v-else-if="previewing">
              <v-progress-circular color="primary" indeterminate />
            </p>
          </div>
        </v-expand-transition>
        <v-expand-transition>
          <div
            v-if="proposalPreviews.length"
            class="d-flex flex-column ga-3 my-6"
            id="proposal-preview"
          >
            <ProposalCard
              v-for="(p, index) in proposalPreviews"
              :key="index"
              readOnly
              :p="p"
              :class="{ previewing }"
            />
          </div>
        </v-expand-transition>
        <v-spacer />
        <v-alert
          v-if="done"
          type="success"
          :text="$t('allDone')"
          class="mt-8 flex-grow-0"
        />
        <div v-if="done" class="text-right mt-4">
          <v-btn color="primary" :text="$t('close')" @click="close" />
        </div>
        <div v-else class="text-right mt-4">
          <v-btn :text="$t('cancel')" variant="text" @click="close" />
          <v-btn
            color="primary"
            :disabled="
              !proposalPreviews.length || previewing || saving || tooMany
            "
            prepend-icon="mdi-text-box-plus-outline"
            :text="
              proposal
                ? $t('update')
                : isSplit
                  ? $t('proposal.publishCount', paragraphs.length)
                  : $t('publish')
            "
            @click="saveProposal"
          />
        </div>
      </div>
    </template>
  </DefaultDialog>
</template>

<style lang="sass">
.proposal-editor .ql-editor
  min-height: 140px

#proposal-preview
  .previewing
    opacity: .6
</style>
