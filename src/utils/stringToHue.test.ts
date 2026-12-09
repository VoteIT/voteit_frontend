import { expect, test } from 'vitest'
import stringToHue from './stringToHue'

test('stringToHue', () => {
  expect(stringToHue('test-1')).toEqual(233)
  expect(stringToHue('test-2')).toEqual(202)
  expect(stringToHue('test-3')).toEqual(171)
  expect(stringToHue('test-4')).toEqual(140)
  expect(stringToHue('test-5')).toEqual(109)
  expect(stringToHue('test-6')).toEqual(78)
  expect(stringToHue('test-7')).toEqual(47)
  expect(stringToHue('test-8')).toEqual(16)
  expect(stringToHue('test-9')).toEqual(345)
})
