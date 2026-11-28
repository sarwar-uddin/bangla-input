import { defineConfig } from 'vitest/config';

// Node 25+ ships a global `localStorage` (Web Storage) that shadows happy-dom's in test workers.
const nodeMajor = Number(process.versions.node.split('.')[0]);
const execArgv = nodeMajor >= 25 ? ['--no-experimental-webstorage'] : [];

export default defineConfig({
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    // Core tests run in Node; DOM and React tests opt in with `@vitest-environment happy-dom`.
    environment: 'node',
    execArgv,
  },
});
