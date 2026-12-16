import { createPinia } from 'pinia'

export default createPinia()

const bootStores: (() => unknown)[] = []

/**
 * Have stores created when the app starts, before the socket connects. A
 * store that listens to a content type in its setup must be: a message that
 * comes before anyone listens is dropped. Call from the module's index.ts.
 */
export function createAtBoot(...stores: (() => unknown)[]) {
  bootStores.push(...stores)
}

/** Create the stores given to createAtBoot. main.ts calls it once pinia is installed. */
export function createBootStores() {
  for (const useStore of bootStores) useStore()
}
