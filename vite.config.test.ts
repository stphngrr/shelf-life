// ABOUTME: Tests the Vite configuration's public path for each way the app is served.
// ABOUTME: GitHub Pages serves the app from /shelf-life/, and `vite preview` must serve the build the same way.
// @vitest-environment node

import type { ConfigEnv, UserConfig } from 'vite'
import config from './vite.config.ts'

function baseFor(env: Omit<ConfigEnv, 'mode'>): string | undefined {
  if (typeof config !== 'function') throw new Error('vite.config.ts should export a config function')
  return (config({ mode: 'production', ...env }) as UserConfig).base
}

describe('vite config base path', () => {
  it('serves the dev server from the root', () => {
    expect(baseFor({ command: 'serve', isPreview: false })).toBe('/')
  })

  it('builds for the GitHub Pages path', () => {
    expect(baseFor({ command: 'build' })).toBe('/shelf-life/')
  })

  it('previews the build at the GitHub Pages path, where its assets are', () => {
    expect(baseFor({ command: 'serve', isPreview: true })).toBe('/shelf-life/')
  })
})
