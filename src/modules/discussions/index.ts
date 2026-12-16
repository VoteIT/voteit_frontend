import { getApiLink } from '@/utils/restApi'
import { createAtBoot } from '@/plugins/pinia'

import { meetingExportPlugins } from '../exportImport/registry'

import useDiscussionStore from './useDiscussionStore'

function getDownloadFormat(meeting: number, format: 'csv' | 'json') {
  return {
    format,
    url: getApiLink(`export-discussion-posts/${meeting}/${format}/`)
  }
}

meetingExportPlugins.register({
  id: 'discussions',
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
    return t('discussion.discussions')
  }
})

// They listen to content types
createAtBoot(useDiscussionStore)
