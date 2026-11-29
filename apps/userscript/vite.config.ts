import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import monkey from 'vite-plugin-monkey'

// Scaffold only; the `userscript` worker owns this file.
export default defineConfig({
  plugins: [
    preact(),
    monkey({
      entry: 'src/main.ts',
      userscript: {
        name: 'Userscript+ : Show Site All UserJS',
        namespace: 'https://github.com/jae-jae/Userscript-Plus',
        match: ['*://*/*'],
        noframes: true,
      },
      build: { fileName: 'userscript-plus.user.js' },
    }),
  ],
})
