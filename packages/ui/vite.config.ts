import { resolve } from 'node:path'
import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

export default defineConfig({
  root: resolve(import.meta.dirname, 'dev'),
  plugins: [preact()],
})
