/**
 * ts-jest, loaded only when a file has to be compiled.
 *
 * ts-jest loads the whole TypeScript compiler in every Jest worker, even when each
 * file comes from Jest's cache. This computes the cache key without it, from
 * everything the output depends on, and leaves the compiling to ts-jest.
 */
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
// Besides the file itself, the output depends on these.
const environment = [
  __filename,
  path.join(ROOT, 'tsconfig.json'),
  path.join(ROOT, '__tests__', 'tsconfig.json'),
  require.resolve('ts-jest/package.json'),
  require.resolve('typescript/package.json'),
].map((file) => fs.readFileSync(file, 'utf8'));

module.exports = {
  createTransformer(tsJestOptions) {
    let tsJest;
    return {
      getCacheKey(source, file, { configString, instrument }) {
        const hash = createHash('sha256');
        for (const part of [
          ...environment,
          process.version,
          configString,
          String(instrument),
          path.relative(ROOT, file),
          source,
        ]) {
          hash.update(part).update('\0');
        }
        return hash.digest('hex');
      },
      process(source, file, options) {
        tsJest ??= require('ts-jest').default.createTransformer(tsJestOptions);
        return tsJest.process(source, file, options);
      },
    };
  },
};
