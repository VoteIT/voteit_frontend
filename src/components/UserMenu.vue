<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import { capFirst, getFullName } from '@/utils'
import { languages, currentLocale } from '@/utils/locales'

import DefaultDialog from './DefaultDialog.vue'
import { toggleUserMenu } from './events'
import UserAvatar from './UserAvatar.vue'
import useAuthStore from '@/modules/auth/useAuthStore'
import useLoginMethods from '@/modules/auth/useLoginMethods'
import SwitchProfileDialog from '@/modules/organisations/SwitchProfileDialog.vue'

const router = useRouter()

const authStore = useAuthStore()
// Which provider's pages to offer follows the one that opened this session,
// which the user payload names.
const { logoutURL, manageAccountURL, sessionProvider } = useLoginMethods()

const userMenuOpen = ref(false)
toggleUserMenu.on(() => {
  userMenuOpen.value = !userMenuOpen.value
})

function setCurrentLocale(locale: string, close: () => void) {
  currentLocale.value = locale
  close()
}

async function logout() {
  userMenuOpen.value = false
  // Ending the provider's session too, where we can tell whose it was -
  // otherwise the next login would go through without asking anything. Read
  // before logging out: the URL is derived from the user we're about to drop.
  const providerLogoutURL = logoutURL.value
  await authStore.logout()
  if (providerLogoutURL) location.assign(providerLogoutURL)
  else router.push({ name: 'home' })
}

const langs = computed(() =>
  languages.map((locale) => ({
    isActive: locale === currentLocale.value,
    locale,
    title: capFirst(
      new Intl.DisplayNames([locale], { type: 'language' }).of(locale)!
    )
  }))
)
</script>

<template>
  <!-- With a pending removal, `removalGate` turns every route back to the abort page - so links are disabled -->
  <v-navigation-drawer
    v-if="authStore.user"
    location="right"
    v-model="userMenuOpen"
    disable-resize-watcher
    temporary
  >
    <v-list nav density="comfortable">
      <v-list-item class="no-prepend">
        <UserAvatar size="large" class="my-2" />
        <v-list-item-title class="text-h6 pb-1">{{
          getFullName(authStore.user)
        }}</v-list-item-title>
        <v-list-item-subtitle>{{ authStore.user.userid }}</v-list-item-subtitle>
      </v-list-item>
      <v-divider v-if="$slots.prependProfile" class="my-3" />
      <slot name="prependProfile"></slot>
      <v-divider class="my-3" />
      <v-list-item
        :disabled="authStore.hasRequestedRemoval"
        prepend-icon="mdi-account"
        :title="$t('profile.profile')"
        :to="{ name: 'profile' }"
      />
      <SwitchProfileDialog>
        <template #activator="{ props }">
          <v-list-item
            prepend-icon="mdi-account-switch"
            :title="$t('organization.switchProfile')"
            v-bind="props"
          />
        </template>
      </SwitchProfileDialog>
      <DefaultDialog :title="$t('language.choose')">
        <template #activator="{ props }">
          <v-list-item
            prepend-icon="mdi-translate"
            :title="$t('language.choose')"
            v-bind="props"
          />
        </template>
        <template #default="{ close }">
          <p class="my-2">
            {{ $t('language.disclaimer') }}
          </p>
          <v-list class="my-4" color="primary">
            <v-list-item
              v-for="{ isActive, locale, title } in langs"
              :key="locale"
              :active="isActive"
              :disabled="isActive"
              :title="title"
              @click="setCurrentLocale(locale, close)"
            />
          </v-list>
          <div class="text-right">
            <v-btn :text="$t('cancel')" variant="text" @click="close" />
          </div>
        </template>
      </DefaultDialog>
    </v-list>
    <template #append>
      <v-list nav density="comfortable">
        <v-list-item
          :disabled="authStore.hasRequestedRemoval"
          prepend-icon="mdi-information-outline"
          :to="{ name: 'about' }"
          :title="$t('about.title')"
        />
        <v-list-item
          v-if="manageAccountURL"
          v-tooltip="{
            text: $t('auth.manageAccountAt', { title: sessionProvider?.title })
          }"
          append-icon="mdi-open-in-new"
          prepend-icon="mdi-account-cog"
          :href="manageAccountURL"
          rel="noopener"
          :title="sessionProvider?.title"
        />
        <v-list-item
          prepend-icon="mdi-logout"
          @click="logout"
          :title="$t('auth.logout')"
        />
      </v-list>
    </template>
  </v-navigation-drawer>
</template>
