import { readFile, writeFile } from 'node:fs/promises';
import { defineConfig } from 'tsup';

/** Next.js app-router directive, added to the React entry only (see onSuccess). */
const USE_CLIENT = "'use client';\n";

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'dom/index': 'src/dom/index.ts',
    'prosemirror/index': 'src/prosemirror/index.ts',
    'react/index': 'src/react/index.ts',
  },
  format: ['esm'],
  target: 'es2020',
  platform: 'neutral',
  // Shared code goes into chunks, and the built-in word list (a dynamic import) into its own.
  splitting: true,
  treeshake: true,
  dts: true,
  sourcemap: false,
  clean: true,
  outDir: 'dist',
  external: [/^react(\/.*)?$/, /^react-dom(\/.*)?$/, /^@tiptap\//],
  async onSuccess() {
    const file = 'dist/react/index.js';
    const code = await readFile(file, 'utf8');
    if (!code.startsWith(USE_CLIENT)) await writeFile(file, USE_CLIENT + code);
  },
});
