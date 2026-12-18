import { slugify } from '@/utils'

import type { Meeting } from '../meetings/types'
import type { AgendaItem, AgendaTab } from './types'

/**
 * Route to an agenda item, on its overview unless another tab is given.
 * The meeting only gives the route its slug.
 */
export function getAgendaItemRoute(
  agendaItem: AgendaItem,
  meeting?: Meeting,
  tab: AgendaTab = 'overview'
) {
  return {
    name: 'agendaItem',
    params: {
      id: agendaItem.meeting,
      slug: slugify(meeting?.title),
      aid: agendaItem.pk,
      aslug: slugify(agendaItem.title),
      ...(tab === 'overview' ? {} : { tab })
    }
  }
}
