import { slugify } from '@/utils'

import type { Meeting } from '../meetings/types'
import type { AgendaItem } from './types'

/**
 * Route to an agenda item. The meeting only gives the route its slug.
 */
export function getAgendaItemRoute(agendaItem: AgendaItem, meeting?: Meeting) {
  return {
    name: 'agendaItem',
    params: {
      id: agendaItem.meeting,
      slug: slugify(meeting?.title),
      aid: agendaItem.pk,
      aslug: slugify(agendaItem.title)
    }
  }
}
