import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'
import copy from './config/copy.json' with { type: 'json' }
import { measureMobileBoard } from './src/render/board.browser-fixture.ts'
import { checkMobileCampaign, playMobileChapter, playMobileRules } from './src/ui/chapter.browser-fixture.ts'
import {
  checkShippedLevels, chooseRobotSkin, playAboveParResult, playChapterProgression, playInTwoTabs,
  playLongWayRoundResult, recoverAfterWriteFailure, recoverLocalProgress, upgradeSavedStars,
} from './src/ui/progression.browser-fixture.ts'
import { measureResultLayout } from './src/ui/result-layout.browser-fixture.ts'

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
              checkShippedLevels,
              chooseRobotSkin,
              playAboveParResult,
              playChapterProgression,
              checkMobileCampaign,
              playMobileChapter,
              playMobileRules,
              playInTwoTabs,
              playLongWayRoundResult,
              recoverAfterWriteFailure,
              recoverLocalProgress,
              upgradeSavedStars,
              tap: ({ iframe }, selector: string) => iframe.locator(selector).tap(),
              overrideResetLabel: ({ page }, label: string) => page.route(
                /\/config\/copy\.json(?:\?|$)/,
                (route) => route.fulfill({
                  contentType: 'text/javascript',
                  body: `export default ${JSON.stringify({ ...copy, actions: { ...copy.actions, reset: label } })}`,
                }),
                { times: 1 },
              ),
            },
          },
        },
      },
    ],
  },
})
