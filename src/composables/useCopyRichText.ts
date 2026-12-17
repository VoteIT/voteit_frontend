import { onScopeDispose, shallowRef } from 'vue'

// Elements that make no sense outside the app, such as buttons and icons
const DEFAULT_EXCLUDE = 'button, .v-icon, .d-print-none'
const COPIED_DURATION = 2_000

const isSupported =
  typeof ClipboardItem !== 'undefined' &&
  !!navigator.clipboard?.write &&
  (ClipboardItem.supports?.('text/html') ?? true)

/**
 * Clone an element and strip things that only make sense inside the app:
 * excluded elements, classes, inline Vue scoping attributes etc.
 */
function cleanClone(el: HTMLElement, exclude: string) {
  const clone = el.cloneNode(true) as HTMLElement
  for (const node of clone.querySelectorAll(exclude)) node.remove()
  for (const node of [clone, ...clone.querySelectorAll('*')]) {
    for (const { name } of [...node.attributes]) {
      if (name === 'class' || name === 'style' || name.startsWith('data-'))
        node.removeAttribute(name)
    }
  }
  return clone
}

/**
 * Copy an element's content to the clipboard as rich text (HTML), with a
 * plain text version for targets that don't accept HTML.
 * Must be called from a user gesture, like a click handler.
 */
export default function useCopyRichText(options?: { exclude?: string }) {
  const exclude = options?.exclude ?? DEFAULT_EXCLUDE
  const copied = shallowRef(false)
  let timeout: ReturnType<typeof setTimeout> | undefined

  async function copy(el: HTMLElement) {
    const clone = cleanClone(el, exclude)
    // innerText needs a rendered element to produce line breaks
    const text = el.innerText
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([clone.innerHTML], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      })
    ])
    copied.value = true
    clearTimeout(timeout)
    timeout = setTimeout(() => (copied.value = false), COPIED_DURATION)
  }

  onScopeDispose(() => clearTimeout(timeout))

  return { copied, copy, isSupported }
}
