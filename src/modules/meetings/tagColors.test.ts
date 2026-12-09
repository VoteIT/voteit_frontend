import { expect, test } from 'vitest'

import { getTagColorRules, startTagColors } from './tagColors'

function tagHTML(value: string) {
  return `<span class="mention" data-denotation-char="#" data-value='${value}'>#${value}</span>`
}

test('adds one colour rule per tag, found in DOM and on insertion', async () => {
  const root = document.createElement('div')
  root.innerHTML = tagHTML('existing')
  document.body.append(root)
  startTagColors(root)
  expect(getTagColorRules()).toHaveLength(1)

  const added = document.createElement('p')
  added.innerHTML = tagHTML('added') + tagHTML('added') + tagHTML('åäö-1')
  root.append(added)
  await new Promise((resolve) => setTimeout(resolve))

  const rules = getTagColorRules()
  expect(rules).toHaveLength(3)
  expect(rules[1]).toContain('[data-value="added"]')
  expect(rules[2]).toContain('[data-value="åäö-1"]')

  // A chip patched in place, as Vue does when Tag.vue's name changes
  added.querySelector('span')!.dataset.value = 'renamed'
  await new Promise((resolve) => setTimeout(resolve))
  expect(getTagColorRules()).toHaveLength(4)
  expect(getTagColorRules()[3]).toContain('[data-value="renamed"]')
})
