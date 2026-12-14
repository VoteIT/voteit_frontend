import { useRouter } from 'vue-router'

import useAuthStore from './useAuthStore'
import useLoginMethods from './useLoginMethods'

/** Log out on the user's request, and leave for somewhere that needs no session. */
export default function useLogout() {
  const router = useRouter()
  const authStore = useAuthStore()
  const { logoutURL } = useLoginMethods()

  return async function logout() {
    // Ending the provider's session too, where we can tell whose it was -
    // otherwise the next login would go through without asking anything. Read
    // before logging out: the URL is derived from the user we're about to drop.
    const providerLogoutURL = logoutURL.value
    await authStore.logout()
    if (providerLogoutURL) location.assign(providerLogoutURL)
    else await router.push({ name: 'home' })
  }
}
