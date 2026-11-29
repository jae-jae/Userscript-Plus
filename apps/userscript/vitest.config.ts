import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: {
    __USP_E2E__: false,
  },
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
