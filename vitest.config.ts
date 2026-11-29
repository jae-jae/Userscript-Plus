import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/userscript', 'apps/extension'],
    passWithNoTests: true,
  },
})
