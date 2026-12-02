import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'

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
            commands: {
              tap: ({ iframe }, selector: string) => iframe.locator(selector).tap(),
            },
            headless: true,
            instances: [{ browser: 'chromium' }],
            viewport: { width: 375, height: 812 },
          },
        },
      },
    ],
  },
})
