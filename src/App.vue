<script setup lang="ts">
import 'resize-observer-polyfill/dist/ResizeObserver.global'

import { watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStyleTag } from '@vueuse/core'

import { versions } from './socket'
import { openDialogEvent } from './utils/events'
import Dialogs from './components/Dialogs.vue'
import Loader from './components/Loader.vue'
import Modal from './components/Modal.vue'
import NavigationProgress from './components/NavigationProgress.vue'
import OnlineStatus from './components/OnlineStatus.vue'
import LoginRequiredView from './modules/auth/LoginRequiredView.vue'
import { needsLogin } from './modules/auth/loginGate'
import useOrgProfile from './modules/organisations/useOrgProfile'

// Boot loading lives in src/loader, started from main.ts before the router's
// first navigation - waiting for a component to mount would be too late.

const { t } = useI18n()
useStyleTag(useOrgProfile().themeStyles, { id: 'org-profile-theme' })

function promptVersionReload() {
  openDialogEvent.emit({
    resolve(reload) {
      if (reload) location.reload()
      else setTimeout(promptVersionReload, 30_000) // re-ask after 30 s to give users time to finish their action
    },
    title: t('system.versionReloadQuery'),
    dismissible: false,
    no: t('system.reloadLater'),
    yes: t('system.reloadNow')
  })
}

watchEffect(() => {
  const clientVersion = import.meta.env.VITE_FRONTEND_VERSION
  if (!(versions.value && clientVersion)) return
  if (versions.value.frontend !== clientVersion) promptVersionReload()
})
</script>

<template>
  <v-app>
    <router-view v-slot="{ Component, route }">
      <LoginRequiredView v-if="needsLogin(route)" />
      <component v-else :is="Component" />
    </router-view>
    <OnlineStatus class="d-print-none" />
    <Modal />
    <Dialogs />
    <Loader />
    <NavigationProgress />
  </v-app>
</template>

<style lang="sass">
@use './theme/fonts.sass'

*
  box-sizing: border-box

// Mimics <v-chip size="x-small" variant="flat"> as rendered by Tag.vue. Global, since mentions show up in any
// rendered HTML, not only Richtext.
// "body" outweighs quill-mention's own .mention rule, which may load later.
body .mention
  display: inline-flex
  align-items: center
  vertical-align: middle
  width: auto
  height: 20px
  padding: 0 8px
  margin-right: 0
  border-radius: 9999px
  background-color: rgba(var(--v-theme-primary), .3)
  font-size: .625rem
  line-height: 1
  white-space: nowrap
  print-color-adjust: exact
  > span
    margin: 0

// #tags: Tag.vue chips and mentions alike. --tag-hue is set per tag by modules/meetings/tagColors.ts
// Two attribute selectors outweigh Vuetify's .v-chip--variant-flat colours.
[data-denotation-char="#"][data-value]
  // Without --tag-hue, --tag-bg is invalid and the grey fallback below is used instead
  --tag-bg: hsl(var(--tag-hue), 40%, 80%)
  background-color: var(--tag-bg, hsl(0, 0%, 80%))
  color: #000
  // OKLCH gives every hue the same perceived lightness. With var() the browser can't drop an unknown colour
  // function at parse time, so a plain second declaration would not fall back to HSL - hence @supports.
  @supports (color: oklch(0 0 0))
    --tag-bg: oklch(.85 .06 var(--tag-hue))
  // Tag.vue chips aren't .mention
  print-color-adjust: exact

// Set by useTags on containers where a tag click does something
.tags-clickable .mention[data-denotation-char="#"]
  cursor: pointer

// Mention of a removed user, see REMOVED_MENTION in the backend's voteit/core/anonymise.py.
// Also hides what the editor renders inside it. The label is set in utils/locales.ts.
.mention[data-value=":removed:"]
  > *
    display: none
  &::before
    content: "@" var(--removed-user-label) " (" attr(data-id) ")"

.v-sheet,
.v-list
  --v-border-opacity: 1 !important

.v-btn
  text-transform: none !important
  letter-spacing: .04em !important

.btn-controls
  display: flex
  align-items: flex-end
  > .v-btn
    margin-right: .2rem
    &:last-child
      margin-right: 0

.btn-group
  .v-btn:not(:first-child)
    border-top-left-radius: 0
    border-bottom-left-radius: 0
  .v-btn:not(:last-child)
    border-top-right-radius: 0
    border-bottom-right-radius: 0

/* Vuetify has an elusive blocked scrolling issue. This disables scroll blocking. */
html.v-overlay-scroll-blocked
  position: initial !important
  overflow-y: auto !important

@media print
  .v-main
    padding: 0 !important

  .v-row,
  .v-application__wrap,
  .v-layout
    display: block !important
</style>
