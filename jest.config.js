/** @type {import('jest').Config} */
module.exports = {
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',
  clearMocks: true,
  collectCoverage: true,
  collectCoverageFrom: ['src/**/*.{ts,tsx}'],
  coverageDirectory: 'coverage',
  errorOnDeprecated: true,
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
  setupFilesAfterEnv: ['<rootDir>/__tests__/setup.js'],
  // Only these hold modules and tests. Keeps Jest out of dist/ while a build rewrites it.
  roots: ['<rootDir>/src', '<rootDir>/__tests__'],
  testEnvironment: 'node',
  testMatch: ['**/__tests__/*/**.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'],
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
