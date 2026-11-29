import { execSync } from 'node:child_process'
import path from 'node:path'

export default function globalSetup(): void {
  const appDir = path.resolve(import.meta.dirname, '..')
  execSync('pnpm exec vite build', {
    cwd: appDir,
    stdio: 'inherit',
  })
}
