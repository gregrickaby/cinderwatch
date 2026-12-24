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
        'src/util.ts',
        'src/layout.ts',
        'src/waves.ts',
        'src/economy.ts',
        'src/combat.ts',
        'src/leaderboard.ts',
        'src/leaderboard-rows.ts',
        'src/initials.ts',
        'src/challenge.ts',
        'src/share.ts',
        'src/screens.ts',
        'src/screen-music.ts',
        'src/loading-progress.ts',
        'src/command-score.ts',
        'src/save.ts',
        'src/rewards.ts',
        'src/jam.ts',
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
