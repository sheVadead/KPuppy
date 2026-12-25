import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { copyFileSync, mkdirSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import pkg from './package.json'

function copyWebosMetaPlugin() {
  return {
    name: 'copy-webos-meta',
    closeBundle() {
      const srcDir = 'webos-meta'
      const destDir = 'dist'
      if (!existsSync(destDir)) {
        mkdirSync(destDir, { recursive: true })
      }
      for (const file of readdirSync(srcDir)) {
        const srcPath = join(srcDir, file)
        const destPath = join(destDir, file)
        if (file === 'appinfo.json') {
          const appinfo = JSON.parse(readFileSync(srcPath, 'utf-8'))
          appinfo.version = pkg.version
          writeFileSync(destPath, JSON.stringify(appinfo, null, 2))
        } else {
          copyFileSync(srcPath, destPath)
        }
      }

      const htmlPath = join(destDir, 'index.html')
      let html = readFileSync(htmlPath, 'utf-8')
      html = html.replace(' type="module"', '')
      html = html.replace(' crossorigin', '')
      html = html.replace('<script src=', '<script defer src=')
      writeFileSync(htmlPath, html)
    }
  }
}

export default defineConfig({
  plugins: [preact(), copyWebosMetaPlugin()],
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  build: {
    target: 'chrome53',
    outDir: 'dist',
    minify: 'esbuild',
    // Fonts and icons ship inside the bundle: file:// cannot be fetched on webOS.
    assetsInlineLimit: 200000,
    rollupOptions: {
      output: {
        manualChunks: undefined,
        format: 'iife'
      }
    }
  }
})
