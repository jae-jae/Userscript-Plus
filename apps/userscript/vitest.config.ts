import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    name: 'userscript',
    environment: 'happy-dom',
    include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
  },
})
