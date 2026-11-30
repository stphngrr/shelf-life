// ABOUTME: Vite build configuration for the shelf-life SPA.
// ABOUTME: Configures React, Tailwind CSS, Vitest, and the GitHub Pages path for builds.

/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the app from /shelf-life/, and `vite preview` serves the build the same way;
  // the dev server stays at the root.
  base: command === 'build' || isPreview ? '/shelf-life/' : '/',
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts', 'vite.config.test.ts'],
    setupFiles: './src/test/setup.ts',
  },
}))
