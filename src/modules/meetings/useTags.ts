import { imap } from 'itertools'
import { inject, InjectionKey, onMounted, Ref, watch } from 'vue'

import { tagify } from '@/utils'
const domParser = new DOMParser()

export const TagsKey: InjectionKey<Ref<Set<string>>> = Symbol('tags')
export const TagClickHandlerKey = Symbol('tagClickHandler') as InjectionKey<
  ((tag: string) => void) | undefined
>

export function getHTMLTags(html: string) {
  const tagElems = domParser
    .parseFromString(html, 'text/html')
    .querySelectorAll<HTMLElement>('[data-denotation-char="#"]')
  return new Set(imap(tagElems, (elem) => tagify(elem.dataset.value!)))
}

function isHTMLElement(el: EventTarget): el is HTMLElement {
  return 'dataset' in el
}

export default function useTags(el?: Ref<HTMLElement | null>) {
  const outerClickHandler = inject(TagClickHandlerKey, undefined)

  if (el) {
    function clickHandler(ev: MouseEvent) {
      if (!outerClickHandler || !ev.target || !isHTMLElement(ev.target)) return
      const tagElem = ev.target.closest<HTMLElement>(
        '[data-denotation-char="#"]'
      )
      if (tagElem?.dataset.value && !tagElem.classList.contains('disabled'))
        outerClickHandler(tagElem.dataset.value)
    }

    function attach(elem: HTMLElement) {
      elem.addEventListener('click', clickHandler)
      // Lets CSS give tags a pointer only where clicking them does something
      if (outerClickHandler) elem.classList.add('tags-clickable')
    }

    onMounted(() => {
      if (el.value) attach(el.value)
    })
    watch(el, (elem) => {
      if (elem) attach(elem)
    })
  }
}
