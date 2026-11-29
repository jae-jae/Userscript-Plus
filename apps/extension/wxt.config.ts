import preact from '@preact/preset-vite'
import { defineConfig } from 'wxt'

// Scaffold only; the `extension` worker owns this file.
export default defineConfig({
  manifest: {
    name: 'Userscript+',
    description: 'Show all userscripts available for the current site.',
  },
  vite: () => ({ plugins: [preact()] }),
})
