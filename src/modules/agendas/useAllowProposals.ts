import { computed, MaybeRefOrGetter, shallowRef, toValue } from 'vue'

import { minTime } from '@/utils'
import useErrorHandler from '@/composables/useErrorHandler'

import { agendaItemType } from './contentTypes'
import useAgendaItem from './useAgendaItem'

/**
 * Whether an agenda item takes proposals, and changing it. Saves instantly.
 */
export default function useAllowProposals(agendaId: MaybeRefOrGetter<number>) {
  const { agendaItem, canChangeAgendaItem } = useAgendaItem(agendaId)
  const { handled } = useErrorHandler({ target: 'dialog' })

  const allowProposals = computed(() => !agendaItem.value?.block_proposals)

  const saving = shallowRef(false)
  async function setAllowProposals(value: boolean) {
    saving.value = true
    await handled(
      () =>
        minTime(
          agendaItemType.api.patch(toValue(agendaId), {
            block_proposals: !value
          })
        ),
      'block_proposals'
    )
    saving.value = false
  }

  return { allowProposals, canChangeAgendaItem, saving, setAllowProposals }
}
