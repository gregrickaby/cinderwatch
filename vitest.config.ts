import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      include: [
        'src/00-util.ts',
        'src/30-layout.ts',
        'src/63-waves.ts',
        'src/64-economy.ts',
        'src/65-combat.ts',
      ],
      exclude: ['**/*.d.ts', '**/*.test.ts'],
      reporter: ['text-summary', 'text', 'html'],
      // Enforced minimums. Raising them is fine; lowering them is not.
      thresholds: {
        branches: 95,
        functions: 95,
        lines: 95,
        statements: 95,
      },
    },
  },
})
