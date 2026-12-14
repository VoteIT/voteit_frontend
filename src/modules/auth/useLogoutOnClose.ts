import { useEventListener } from '@vueuse/core'

import useAuthStore from './useAuthStore'

/**
 * Log out when the tab is closed, while the component is mounted and
 * `enabled` says so. Best effort: a crash, or a phone killing the browser,
 * tells us nothing.
 *
 * Browsers don't tell closing apart from the user reloading or typing another
 * address, so those log out too. Navigation the page starts itself does
 * announce itself, and is left alone. It has to be: switching profile ends in a
 * reload, and logging out there would end the new session. Hence nothing
 * happens in browsers without the Navigation API.
 */
export default function useLogoutOnClose(enabled: () => boolean) {
  if (!('navigation' in window)) return
  const authStore = useAuthStore()
  let navigating = false

  useEventListener(window.navigation, 'navigate', (e: NavigateEvent) => {
    if (!e.destination.sameDocument) navigating = true
  })

  useEventListener(window, 'pagehide', () => {
    if (navigating || !enabled()) return
    // Nobody is left to tell if it fails
    authStore.logout({ keepalive: true }).catch(() => {})
  })

  // Back from the back/forward cache, with the state from before the logout
  useEventListener(window, 'pageshow', (e: PageTransitionEvent) => {
    if (!e.persisted) return
    navigating = false
    authStore.fetchAuthenticatedUser()
  })
}
