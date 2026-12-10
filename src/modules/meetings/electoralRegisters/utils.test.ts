import { describe, expect, test } from 'vitest'

import { diffRegisters } from './utils'

function register(weights: [number, number][]) {
  return { weights: weights.map(([user, weight]) => ({ user, weight })) }
}

describe('diffRegisters', () => {
  test('finds added, removed and changed voters', () => {
    const diff = diffRegisters(
      register([
        [1, 1],
        [2, 1],
        [3, 2]
      ]),
      register([
        [1, 1],
        [3, 5],
        [4, 1]
      ])
    )
    expect(diff).toEqual({
      added: [{ user: 4, weight: 1 }],
      removed: [{ user: 2, weight: 1 }],
      changed: [{ user: 3, from: 2, to: 5 }]
    })
  })

  test('identical registers have no differences', () => {
    const er = register([
      [1, 1],
      [2, 3]
    ])
    expect(diffRegisters(er, er)).toEqual({
      added: [],
      removed: [],
      changed: []
    })
  })

  test('handles empty registers', () => {
    expect(diffRegisters(register([]), register([[1, 1]]))).toEqual({
      added: [{ user: 1, weight: 1 }],
      removed: [],
      changed: []
    })
  })
})
