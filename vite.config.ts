import { execSync } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

function readGit(cmd: string): string {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

function resolveAppCommit(): string {
  const cfSha = process.env.CF_PAGES_COMMIT_SHA?.trim()
  if (cfSha) return cfSha.slice(0, 7)
  return readGit('git rev-parse --short HEAD') || 'local'
}

function resolveAppVersion(commit: string): string {
  const explicit = process.env.VITE_APP_VERSION?.trim()
  if (explicit) return explicit
  const exactTag = readGit('git describe --tags --exact-match')
  if (exactTag) return exactTag
  const latestTag = readGit('git describe --tags --abbrev=0')
  if (latestTag) {
    return commit && commit !== 'local' ? `${latestTag}+${commit}` : latestTag
  }
  return commit && commit !== 'local' ? `dev-${commit}` : 'dev'
}

const appCommit = resolveAppCommit()
const appVersion = resolveAppVersion(appCommit)

export default defineConfig({
  plugins: [vue()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_COMMIT__: JSON.stringify(appCommit),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
})
