import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'
import { measureMobileBoard } from './src/render/board.browser-fixture.ts'
import { checkMobileCampaign, playMobileChapter } from './src/ui/chapter.browser-fixture.ts'
import {
  chooseRobotSkin, playChapterProgression, playInTwoTabs, recoverAfterWriteFailure, recoverLocalProgress,
} from './src/ui/progression.browser-fixture.ts'
import { measureResultLayout } from './src/ui/result.browser-fixture.ts'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          exclude: [...configDefaults.exclude, '**/*.browser.test.ts'],
        },
      },
      {
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            provider: playwright({ contextOptions: { hasTouch: true } }),
            headless: true,
            instances: [{ browser: 'chromium' }],
            viewport: { width: 375, height: 812 },
            commands: {
              measureMobileBoard,
              measureResultLayout,
              chooseRobotSkin,
              playChapterProgression,
              checkMobileCampaign,
              playMobileChapter,
              playInTwoTabs,
              recoverAfterWriteFailure,
              recoverLocalProgress,
              tap: ({ iframe }, selector: string) => iframe.locator(selector).tap(),
            },
          },
        },
      },
    ],
  },
})
