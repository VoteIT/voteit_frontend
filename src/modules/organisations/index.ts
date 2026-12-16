import router from '@/router'
import { createAtBoot } from '@/plugins/pinia'

import { meetingListRequirement } from '../meetings/listRequirement'
import AboutView from './AboutView.vue'
import HomeView from './HomeView.vue'
import OrgControlPanelView from './OrgControlPanelView.vue'
import ProfileView from './ProfileView.vue'
import {
  contactInfoManagersRequirement,
  contactInfoPanelRequirement
} from './useContactInfo'
import { removalRequestsPanelRequirement } from './useRemovalRequests'
import { tosPanelRequirement } from './useTermsOfService'
import useOrgStore from './useOrgStore'

router.addRoute({
  component: HomeView,
  name: 'home',
  path: '/',
  // Signed out this is the front page, with the login button on it - and the
  // meeting list is simply not loaded
  meta: { anonymous: true, load: meetingListRequirement }
})

router.addRoute({
  component: ProfileView,
  name: 'profile',
  path: '/profile',
  // Titles of meetings in the vote retention card
  meta: { load: meetingListRequirement }
})

router.addRoute({
  component: AboutView,
  name: 'about',
  path: '/about',
  meta: { anonymous: true }
})

router.addRoute({
  component: OrgControlPanelView,
  name: 'orgControlPanel',
  path: '/control-panel/:panel?',
  meta: {
    load: [
      tosPanelRequirement,
      contactInfoPanelRequirement,
      contactInfoManagersRequirement,
      removalRequestsPanelRequirement
    ]
  }
})

// They listen to content types
createAtBoot(useOrgStore)
