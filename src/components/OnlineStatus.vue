<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { vElementHover } from '@vueuse/components'
import { useOnline } from '@vueuse/core'

import { socket, socketState } from '@/socket'
import { ThemeColor } from '@/utils/types'
import useAuthStore from '@/modules/auth/useAuthStore'

const MAX_RETRIES = 5
/**
 * How long a connection must stay open before it counts as working. One the
 * server drops sooner - a consumer raising on connect, say - still counts
 * towards MAX_RETRIES, so it can't keep us reconnecting forever.
 */
const STABLE_CONNECTION_MS = 10_000

const { t } = useI18n()
const isOnline = useOnline()

const { isAuthenticated } = storeToRefs(useAuthStore())

const reconnectTime = shallowRef(1)
const reconnectTries = shallowRef(1)
const connectionFailed = shallowRef(false)

let reconnectIntervalId: ReturnType<typeof setInterval>
let stableTimeoutId: ReturnType<typeof setTimeout>

function reconnectTicker() {
  reconnectTime.value--
  if (reconnectTime.value < 1) {
    clearInterval(reconnectIntervalId)
    socket.connect()
  }
}

function startTicker() {
  clearInterval(reconnectIntervalId)
  reconnectIntervalId = setInterval(reconnectTicker, 1000)
}

watch(socketState, (state) => {
  if (!isAuthenticated.value) return // Socket should be closed if this is the case, handled below
  switch (state) {
    case WebSocket.OPEN:
      // Reset reconnection values, once the connection has proven stable
      clearTimeout(stableTimeoutId)
      stableTimeoutId = setTimeout(() => {
        reconnectTime.value = 1
        reconnectTries.value = 1
      }, STABLE_CONNECTION_MS)
      break
    case WebSocket.CLOSED:
      clearTimeout(stableTimeoutId)
      // Turned to closed while authenticated, try again
      if (reconnectTries.value > MAX_RETRIES) {
        connectionFailed.value = true
      } else {
        reconnectTime.value = 2 ** reconnectTries.value++
        startTicker()
      }
      break
  }
})

watch(isAuthenticated, (value) => {
  if (value) socket.connect()
  else socket.close()
})

const displayText = computed(() => {
  if (!isOnline.value) return t('network.none')
  if (!isAuthenticated.value) return
  if (socketState.value === WebSocket.OPEN) return t('network.connected')
  if (connectionFailed.value) return t('network.noConnection')
  if (
    ([WebSocket.CLOSED, WebSocket.CLOSING] as number[]).includes(
      socketState.value!
    )
  )
    return t(
      'network.reconnecting',
      { s: reconnectTime.value },
      reconnectTime.value
    )
  if (socketState.value === WebSocket.CONNECTING) return t('network.connecting')
})

const isConnecting = computed(() => socketState.value === WebSocket.CONNECTING)
const visible = computed(
  () =>
    !isOnline.value ||
    (isAuthenticated.value && socketState.value !== WebSocket.OPEN)
)
const dismissed = shallowRef(false)
const canHover = shallowRef(false)
function onHover() {
  if (canHover.value) dismissed.value = false
}
watch(dismissed, (value) => {
  if (value)
    setTimeout(() => {
      canHover.value = true
    }, 500)
  else canHover.value = false
})

const retryBtn = computed(() => {
  if (!connectionFailed.value) return
  return {
    prependIcon: 'mdi-reload',
    onClick: () => {
      connectionFailed.value = false
      reconnectTries.value = 1
      socket.connect()
    },
    color: ThemeColor.Accent
  }
})
</script>

<style lang="sass">
#socket-info
  z-index: 1010
  position: fixed
  top: -64px
  left: 0
  right: 0
  height: 64px
  background-color: #000
  color: rgb(var(--v-theme-on-error))
  transition: top 500ms ease-in, background-color 250ms
  &.visible
    top: 0
    background-color: rgb(var(--v-theme-error))
    &.dismissed
      top: -58px
      background-color: rgb(var(--v-theme-error))
</style>

<template>
  <div
    v-if="isAuthenticated"
    :class="{ visible, dismissed }"
    id="socket-info"
    class="d-flex align-center"
    v-element-hover="onHover"
  >
    <span class="mx-4">{{ displayText }}</span>
    <v-progress-circular v-if="isConnecting" size="small" indeterminate />
    <v-btn v-if="retryBtn" :text="$t('tryAgain')" v-bind="retryBtn" />
    <v-spacer />
    <v-btn
      class="mr-2"
      icon="mdi-chevron-up"
      size="small"
      variant="text"
      @click="dismissed = true"
    />
  </div>
</template>
