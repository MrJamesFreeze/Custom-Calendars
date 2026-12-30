import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

export default defineConfig(
  globalIgnores([
    'node_modules',
    'dist',
    'test',
    'scripts',
    'eslint.config.mts',
    'esbuild.config.mjs',
    'vitest.config.ts',
    'version-bump.mjs',
    'versions.json',
    'build',
    'demo',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
  ]),
  {
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      parserOptions: {
        projectService: {
          allowDefaultProject: ['manifest.json'],
        },
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.json'],
      },
    },
  },
  ...obsidianmd.configs.recommended,
  {
    // The review of the Obsidian directory checks this too, but the recommended rules leave it out.
    files: ['src/**/*.ts'],
    rules: { '@typescript-eslint/no-misused-promises': 'error' },
  },
);
