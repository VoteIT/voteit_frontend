import { describe, expect, test } from 'vitest'
import type { ComposerTranslation } from 'vue-i18n'
import { shallowRef } from 'vue'

import useExportImport from './useExportImport'

const t = ((key: string) => key) as ComposerTranslation

const DEFAULT_INCLUDED = [
  'include_groups',
  'include_proposals',
  'include_discussions',
  'include_buttons'
]

const without = (...keys: string[]) =>
  DEFAULT_INCLUDED.filter((key) => !keys.includes(key))

test('defaults include content, but clear nothing', () => {
  const { selectionModel } = useExportImport(t)
  expect(selectionModel('include').value).toEqual(DEFAULT_INCLUDED)
  expect(selectionModel('import', 'clear').value).toEqual([])
})

test('options are translated, and limited to the groups', () => {
  const { optionsFor } = useExportImport(t)
  expect(optionsFor('import').value).toEqual([
    expect.objectContaining({
      key: 'add_participants',
      title: 'exportImport.options.addParticipants'
    })
  ])
  const groups = optionsFor('import', 'clear').value.map((o) => o.group)
  expect(new Set(groups)).toEqual(new Set(['import', 'clear']))
})

test('values are those of the groups, deselected ones included', () => {
  const { selectionModel, valuesFor } = useExportImport(t)
  selectionModel('import').value = ['add_participants']
  expect(valuesFor('import')).toEqual({ add_participants: true })
  expect(valuesFor('include')).toEqual({
    include_groups: true,
    include_proposals: true,
    include_discussions: true,
    include_buttons: true,
    include_reactions: false
  })
})

test('a selection leaves other groups alone', () => {
  const { selectionModel, values } = useExportImport(t)
  selectionModel('import').value = ['add_participants']
  selectionModel('clear').value = ['clear_authors']
  expect(values.add_participants).toBe(true)
  selectionModel('clear').value = []
  expect(values.clear_authors).toBe(false)
  expect(values.add_participants).toBe(true)
})

test('forms do not share values', () => {
  useExportImport(t).selectionModel('include').value = []
  expect(useExportImport(t).selectionModel('include').value).toEqual(
    DEFAULT_INCLUDED
  )
})

describe('clone-only options', () => {
  test('are offered only while cloning', () => {
    const clone = shallowRef(false)
    const { options, selectionModel, valuesFor } = useExportImport(
      t,
      () => clone.value
    )
    const include = selectionModel('include')
    const isOffered = () => options.value.some((o) => o.key === 'include_notes')
    expect(isOffered()).toBe(false)
    expect(valuesFor('include')).not.toHaveProperty('include_notes')

    clone.value = true
    expect(isOffered()).toBe(true)
    include.value = [...include.value, 'include_notes']
    expect(valuesFor('include')).toHaveProperty('include_notes', true)

    clone.value = false
    expect(include.value).not.toContain('include_notes')
    expect(valuesFor('include')).not.toHaveProperty('include_notes')
  })
})

describe('constraints', () => {
  function setup() {
    const { selectionModel, values } = useExportImport(t, () => true)
    return {
      clear: selectionModel('clear'),
      include: selectionModel('include'),
      values
    }
  }

  test('group authors are cleared when groups are left out', () => {
    const { clear, include } = setup()
    include.value = without('include_groups')
    expect(clear.value).toEqual(['clear_group_authors'])
    // Keeping the authors takes the groups back
    clear.value = []
    expect(include.value).toEqual(DEFAULT_INCLUDED)
  })

  test('group authors can be cleared with the groups included', () => {
    const { clear, include } = setup()
    clear.value = ['clear_group_authors']
    expect(include.value).toEqual(DEFAULT_INCLUDED)
  })

  test.each([
    ['reactions', 'buttons', 'include_reactions', 'include_buttons'],
    ['notes', 'proposals', 'include_notes', 'include_proposals']
  ])('%s require %s', (_, __, dependent, required) => {
    const { include, values } = setup()
    include.value = without(required)
    expect(values[dependent]).toBe(false)

    include.value = [...include.value, dependent]
    expect(values[required]).toBe(true)
    expect(values[dependent]).toBe(true)

    include.value = include.value.filter((key) => key !== required)
    expect(values[required]).toBe(false)
    expect(values[dependent]).toBe(false)
  })

  test('hold when everything is selected or deselected at once', () => {
    const { clear, include, values } = setup()
    const all = [...DEFAULT_INCLUDED, 'include_reactions', 'include_notes']
    include.value = all
    expect(include.value).toEqual(all)
    include.value = []
    expect(include.value).toEqual([])
    expect(clear.value).toEqual(['clear_group_authors'])
    expect(values.add_participants).toBe(false)
  })
})
