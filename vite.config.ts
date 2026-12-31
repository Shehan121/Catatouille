import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Larger files, such as the label reader, are only downloaded when they are needed. */
const maxShellFileBytes = 1024 * 1024

/** Writes the list of built files into sw.js, so the app can open without a connection. */
function offlineShell(): Plugin {
  let outputDirectory = ''
  return {
    name: 'offline-shell',
    apply: 'build',
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const hash = createHash('sha256')
      const files: string[] = []
      for (const entry of readdirSync(outputDirectory, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || entry.name === 'sw.js') continue
        const path = join(entry.parentPath, entry.name)
        const content = readFileSync(path)
        if (content.length > maxShellFileBytes) continue
        const url = `/${relative(outputDirectory, path).split(sep).join('/')}`
        files.push(url)
        hash.update(url).update(content)
      }

      const workerPath = join(outputDirectory, 'sw.js')
      const worker = readFileSync(workerPath, 'utf8')
      const filled = worker
        .replace("const version = 'development'", `const version = '${hash.digest('hex').slice(0, 12)}'`)
        .replace('const files = []', `const files = ${JSON.stringify(files)}`)
      if (filled.includes("'development'") || filled.includes('const files = []')) {
        throw new Error('sw.js no longer has the lines that offlineShell fills in')
      }
      writeFileSync(workerPath, filled)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlineShell()],
  server: {
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
})
