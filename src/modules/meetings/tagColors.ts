import stringToHue from '@/utils/stringToHue'

/*
 * Colours #tags anywhere on the page: mentions in rendered HTML (Richtext, editor, minutes, print views ...) and
 * Tag.vue chips alike, as both carry data-denotation-char="#" and data-value.
 * CSS can't hash a string, but it can match [data-value]. So keep one stylesheet with a rule per tag seen, and watch
 * the DOM for tags not seen yet.
 */

const TAG_SELECTOR = '[data-denotation-char="#"][data-value]'

// A plain <style> element rather than a constructed stylesheet (adoptedStyleSheets), which
// needs Safari 16.4 / Firefox 101 - below our targets.
const sheet = document.head.appendChild(document.createElement('style')).sheet!
const seen = new Set<string>()

export function addTagColor(tag: string) {
  if (seen.has(tag)) return
  seen.add(tag)
  // Inside a quoted attribute value, only quote and backslash need escaping
  const value = tag.replace(/["\\]/g, '\\$&')
  // The colour itself, with its fallback, is in App.vue
  try {
    sheet.insertRule(
      `[data-denotation-char="#"][data-value="${value}"] { --tag-hue: ${stringToHue(tag)}; }`,
      sheet.cssRules.length
    )
  } catch {
    // Tags are tagified, but stored HTML could hold anything. Without --tag-hue the tag is grey - fine
  }
}

function scan(elem: Element) {
  if (elem.matches(TAG_SELECTOR))
    addTagColor((elem as HTMLElement).dataset.value!)
  for (const tagElem of elem.querySelectorAll<HTMLElement>(TAG_SELECTOR))
    addTagColor(tagElem.dataset.value!)
}

export function startTagColors(root: HTMLElement = document.body) {
  scan(root)
  new MutationObserver((mutations) => {
    for (const { addedNodes, target, type } of mutations) {
      // A Tag.vue chip whose name changes is patched in place, not re-added
      if (type === 'attributes') {
        if (target instanceof Element) scan(target)
        continue
      }
      for (const node of addedNodes) if (node instanceof Element) scan(node)
    }
  }).observe(root, {
    attributeFilter: ['data-value'],
    childList: true,
    subtree: true
  })
}

/** For tests */
export function getTagColorRules() {
  return [...sheet.cssRules].map((rule) => rule.cssText)
}
