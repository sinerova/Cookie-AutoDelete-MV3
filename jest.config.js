/** @type {import('jest').Config} */
module.exports = {
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',
  clearMocks: true,
  // Coverage is collected by `npm test` (--coverage), not by a plain `npx jest <spec>`:
  // it instruments every file in src/, however few specs run.
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
  coverageDirectory: 'coverage',
  // Jest's defaults plus json-summary, which CI reads for the README coverage badge.
  coverageReporters: ['clover', 'json', 'json-summary', 'lcov', 'text'],
  errorOnDeprecated: true,
  // Jest defaults to one worker per CPU thread but one, and each loads its own Node,
  // TypeScript and jsdom. On this suite more workers cost CPU and memory, not time.
  maxWorkers: 2,
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
  setupFilesAfterEnv: ['<rootDir>/__tests__/setup.js'],
  // Only these hold modules and tests. Keeps Jest out of dist/ while a build rewrites it.
  roots: ['<rootDir>/src', '<rootDir>/__tests__'],
  testEnvironment: 'node',
  testMatch: ['**/?(*.)+(spec|test).[jt]s?(x)'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      // Transpile only: type checking is a separate gate (npm run typecheck).
      // CommonJS output keeps jest.spyOn working on module exports.
      {
        diagnostics: false,
        tsconfig: '<rootDir>/__tests__/tsconfig.json',
      },
    ],
  },
  transformIgnorePatterns: ['/node_modules/'],
  watchPathIgnorePatterns: ['<rootDir>/node_modules/'],
};
