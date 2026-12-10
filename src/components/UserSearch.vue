<script lang="ts" setup>
import {
  ComponentPublicInstance,
  computed,
  onBeforeUnmount,
  shallowRef,
  watch
} from 'vue'

import { getFullName } from '@/utils'
import { userType } from '@/modules/organisations/contentTypes'
import type { IUser } from '@/modules/organisations/types'
import UserAvatar from './UserAvatar.vue'

const TYPE_DELAY = 250 // delay in ms
let typeTimeout: ReturnType<typeof setTimeout>

interface Props {
  buttonIcon?: string
  buttonText?: string
  filter?(user: IUser): boolean
  /**
   * Returning a reason shows the user as disabled, with the reason as subtitle.
   */
  disabledReason?(user: IUser): string | undefined
  hint?: string
  /**
   * Awaited before results are shown, e.g. to fetch what disabledReason needs.
   * The signal aborts when a newer search replaces this one.
   */
  prepare?(users: IUser[], signal: AbortSignal): Promise<unknown>
  instant?: boolean
  label?: string
  params?: object
}
const props = withDefaults(defineProps<Props>(), {
  buttonIcon: 'mdi-plus',
  params() {
    return {}
  }
})
const emit = defineEmits(['submit'])

type AnnotatedUser = IUser & {
  disabledReason?: string
  fullName: string
}
function annotate(user: IUser): AnnotatedUser {
  return {
    ...user,
    disabledReason: props.disabledReason?.(user),
    fullName: getFullName(user)
  }
}

function getItemProps(user: AnnotatedUser) {
  return { disabled: !!user.disabledReason }
}

const query = shallowRef('')
const results = shallowRef<AnnotatedUser[]>([])
const selected = shallowRef<number | null>(null)

// A new search aborts the one in flight, so only the latest may set results
let searchController: AbortController | undefined
function abortSearch() {
  searchController?.abort()
  searchController = undefined
}
async function search() {
  abortSearch()
  if (!query.value) {
    results.value = []
    return
  }
  const controller = new AbortController()
  searchController = controller
  const { signal } = controller
  try {
    const data = await userType.api.list(
      { ...props.params, search: query.value },
      { signal }
    )
    const users = props.filter ? data.filter(props.filter) : data
    try {
      await props.prepare?.(users, signal)
    } catch (e) {
      // Still show what was found, even if it can't be annotated correctly
      if (!signal.aborted) console.warn(e)
    }
    if (signal.aborted) return
    results.value = users.map(annotate)
  } catch (e) {
    if (signal.aborted) return
    // Typeahead: a dialog per keystroke would be worse than no results
    results.value = []
    console.warn(e)
  }
}

watch(query, () => {
  if (selected.value) return // Never search when selected
  clearTimeout(typeTimeout)
  typeTimeout = setTimeout(() => {
    search()
  }, TYPE_DELAY)
})

onBeforeUnmount(() => {
  clearTimeout(typeTimeout)
  abortSearch()
})

function deSelect() {
  abortSearch()
  selected.value = null
  query.value = ''
  results.value = []
}

const inputField = shallowRef<ComponentPublicInstance | null>(null)
function submit() {
  if (!selected.value) return
  emit('submit', selected.value)
  deSelect()
  if (props.instant) inputField.value?.$el.focus()
}

const btnProps = computed(() => ({
  prependIcon: props.buttonIcon,
  disabled: !selected.value
}))

if (props.instant) watch(selected, submit)
</script>

<template>
  <div class="user-search-input">
    <v-form
      class="user-search d-flex flex-grow-1"
      :class="{ instant }"
      @submit.prevent="submit"
    >
      <v-autocomplete
        autocomplete="off"
        clearable
        hide-details
        hide-no-data
        no-filter
        item-title="fullName"
        item-value="pk"
        ref="inputField"
        v-model="selected"
        v-model:search="query"
        :label="label"
        :items="results"
        :item-props="getItemProps"
      >
        <template #item="{ item, props }">
          <v-list-item
            link
            :subtitle="item.raw.disabledReason || item.raw.userid || undefined"
            v-bind="props"
          >
            <template #prepend>
              <UserAvatar :user="item.raw" />
            </template>
          </v-list-item>
        </template>
      </v-autocomplete>
      <v-btn
        v-if="!instant"
        class="rounded-s-0"
        color="primary"
        :text="buttonText || $t('add')"
        type="submit"
        v-bind="btnProps"
      />
    </v-form>
    <div v-if="hint" class="v-input__details">
      <v-messages active :messages="hint" />
    </div>
  </div>
</template>

<style lang="sass" scoped>
.user-search-input
  max-width: 480px
.user-search
  &:not(.instant) :deep(.v-field)
    border-top-right-radius: 0
  .v-btn
    height: auto !important
</style>
