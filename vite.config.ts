// ABOUTME: Vite build configuration for the shelf-life SPA.
// ABOUTME: Configures React, Tailwind CSS, Vitest, and the GitHub Pages path for builds.

/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => ({
  // GitHub Pages serves the app from /shelf-life/; the dev server stays at the root.
  base: command === 'build' ? '/shelf-life/' : '/',
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    setupFiles: './src/test/setup.ts',
  },
}))
