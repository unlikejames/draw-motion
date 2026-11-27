/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    // Property tests that render a whole panel on every run can be slow on a busy machine.
    testTimeout: 30000,
    // Lets tests read the shared stylesheet as text (?raw).
    css: { include: [/(ui|editor)\.css/] },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
    // the guides start as already seen in every test (src/testSetup.ts)
    setupFiles: ['src/testSetup.ts'],
  },
})
