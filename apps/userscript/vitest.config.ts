import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      $: 'vite-plugin-monkey/dist/client',
    },
  },
  test: {
    name: 'userscript',
    environment: 'happy-dom',
    include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
  },
})
