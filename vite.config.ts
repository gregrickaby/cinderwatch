import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8').trim()

/** Ends the built page with the game and three.js license texts, since it ships without other files. */
function licenseNotices(): Plugin {
  return {
    name: 'license-notices',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        `${html.trimEnd()}\n<!--\nCinderwatch\n\n${read('./LICENSE')}\n\nthree.js\n\n${read('./node_modules/three/LICENSE')}\n-->\n`,
    },
  }
}

export default defineConfig({
  base: './',
  build: { modulePreload: false },
  plugins: [licenseNotices(), viteSingleFile()],
})
