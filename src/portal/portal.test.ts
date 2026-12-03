import { expect, it } from 'vitest'
import { nullPortal } from './portal'

it('provides no-op hooks for both break points', () => {
  expect(nullPortal.levelComplete('ch1-01')).toBeUndefined()
  expect(nullPortal.chapterComplete('ch1')).toBeUndefined()
})
