import nextJest from 'next/jest.js'
import { pathsToModuleNameMapper } from 'ts-jest'
import fs from 'fs'

const tsconfig = JSON.parse(
  fs.readFileSync('./tsconfig.json', 'utf-8')
    .replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (m, g) => g ? "" : m)
)

// Run tests in the app's timezone so local-vs-UTC date bugs (e.g. toISOString() day shifts) surface on UTC CI runners too.
// Must be set here, before workers start: assigning process.env.TZ inside a test has no effect.
process.env.TZ = 'Europe/Berlin'

// Cap each worker's heap so a full local run stays below about 8 GB (4 workers x 1.5 GB + main process).
// Like TZ, this only reaches workers that start after this line, so it has no effect with --runInBand (CI).
// An explicit --max-old-space-size in NODE_OPTIONS wins.
if (!/--max-old-space-size/.test(process.env.NODE_OPTIONS ?? '')) {
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --max-old-space-size=1536`.trim()
}

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
/** @type {import('jest').Config} */
const customJestConfig = {
  cacheDirectory: '<rootDir>/.jest/cache',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-jsdom',
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
  moduleNameMapper: {
    // Handle CSS imports (if you use CSS modules)
    "\\.(css|less|scss|sass)$": "identity-obj-proxy",
    ...pathsToModuleNameMapper(tsconfig.compilerOptions?.paths || {}, { prefix: '<rootDir>/' }),
  },
  // If you're using TypeScript with a baseUrl to set up directory aliases,
  // you need to tell Jest about these paths too.
  moduleDirectories: ['node_modules', '<rootDir>/'],
  collectCoverageFrom: [
    '**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/node_modules/**',
    '!<rootDir>/.next/**',
    '!<rootDir>/*.config.{js,mjs}', // Updated to include mjs
    '!<rootDir>/coverage/**',
    '!**/__tests__/**', // Exclude test files from coverage
    '!**/*.test.{ts,tsx}', // Exclude test files from coverage
    '!**/*.spec.{ts,tsx}', // Exclude spec files from coverage
  ],
  testMatch: [
    '**/__tests__/**/*.{ts,tsx}',
    '**/?(*.)+(spec|test).{ts,tsx}'
  ],
  transformIgnorePatterns: [
    "node_modules/(?!(isows|@supabase/ssr|@supabase/realtime-js|@supabase/supabase-js|marked)/)"
  ],
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': ['babel-jest', { presets: ['next/babel'] }],
  },
  // Memory optimization settings
  maxWorkers: 4, // With the 1.5 GB heap cap above: at most about 8 GB for a full local run
  workerIdleMemoryLimit: '1GB', // Restart a worker between test files once it holds more than this
  // Increase timeout for slow tests
  testTimeout: 5000,
  // Exclude Playwright, Workers/Vitest, test utilities, and agent skill template tests
  testPathIgnorePatterns: [
    '/e2e/',
    '/playwright/',
    '/\\.agents/',
    '/agent/',
    '/workers/',
    '/__tests__/utils/',
  ],
  // Force exit after tests complete
  forceExit: true,
  // Off by default for local runs: detectOpenHandles forces --runInBand, so all files share one
  // process, maxWorkers and workerIdleMemoryLimit do nothing, and a full local run dies with
  // "heap out of memory". In CI (.github/workflows/ci.yml), Jest runs with --runInBand
  // --detectOpenHandles across a 3-group matrix so each job only handles a third of the suite.
  // To hunt a leaking handle locally, run single files with: npx jest --detectOpenHandles <file>
  detectOpenHandles: false,
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
export default createJestConfig(customJestConfig)
