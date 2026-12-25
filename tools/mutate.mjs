/**
 * Mutation testing: breaks the source in many small ways and reports which
 * breaks the specs notice.
 *
 *   node tools/mutate.mjs mutants.json [--workers 2]
 *
 * mutants.json:
 *   {
 *     "specs": ["services/Libs.spec"],
 *     "mutants": [
 *       { "name": "no guard", "file": "src/services/Libs.ts", "find": "if (!x) return;", "replace": "" }
 *     ]
 *   }
 *
 * `find` must occur exactly once in the file. Each worker is one process that runs
 * Jest again and again, so Node, Jest and TypeScript start only once. It works in a
 * temporary copy of the repository: your files are never changed.
 * Exits with 1 if a mutant survives or cannot be tested.
 */
import { fork } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
const TIMEOUT_MS = 30_000;
const NOT_COPIED = new Set([
  '.git',
  'builds',
  'coverage',
  'dist',
  'node_modules',
]);

// -------------------------------------------------------------------- worker
const work = (dir, cacheDirectory, specs) => {
  process.chdir(dir);
  const { runCLI } = createRequire(path.join(ROOT, 'package.json'))('jest');
  const runSpecs = async () => {
    const { results } = await runCLI(
      {
        _: specs,
        $0: 'jest',
        cacheDirectory,
        coverage: false,
        reporters: [],
        runInBand: true,
        silent: true,
      },
      [dir],
    );
    const tests = results.testResults.flatMap((file) => file.testResults);
    return {
      total: results.numTotalTests,
      failed: tests
        .filter((test) => test.status === 'failed')
        .map((test) => test.fullName),
      // The spec did not load, so none of its tests ran.
      crashed: results.numRuntimeErrorTestSuites > 0,
    };
  };
  process.on('message', async (mutant) => {
    if (!mutant) return process.send(await runSpecs());
    const file = path.join(dir, mutant.file);
    const source = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(
      file,
      source.replace(mutant.find, () => mutant.replace),
    );
    const result = await runSpecs();
    fs.writeFileSync(file, source);
    process.send(result);
  });
};

// ---------------------------------------------------------------------- main
const fail = (msg) => {
  console.error(`[mutate] ERROR: ${msg}`);
  process.exit(2);
};

const checkMutant = ({ name, file, find, replace }) => {
  if (!name || !file || !find || typeof replace !== 'string')
    return 'needs name, file, find and replace';
  const full = path.resolve(ROOT, file);
  if (!full.startsWith(path.join(ROOT, 'src') + path.sep))
    return `${file} is not in src/`;
  if (!fs.existsSync(full)) return `${file} does not exist`;
  const count = fs.readFileSync(full, 'utf8').split(find).length - 1;
  return count === 1 ? '' : `"find" occurs ${count} times in ${file}`;
};

const main = async () => {
  const [input, flag, value] = process.argv.slice(2);
  const workers = flag === '--workers' ? Number(value) : 2;
  if (!input || (flag && flag !== '--workers') || !(workers >= 1))
    fail('usage: node tools/mutate.mjs mutants.json [--workers 2]');
  const { specs, mutants } = JSON.parse(fs.readFileSync(input, 'utf8'));
  if (!specs?.length || !mutants?.length) fail('no specs or no mutants');
  for (const mutant of mutants) {
    const problem = checkMutant(mutant);
    if (problem) fail(`${mutant.name}: ${problem}`);
  }

  const temp = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), 'cad-mutate-')),
  );
  const children = new Set();
  process.on('exit', () => {
    for (const child of children) child.kill('SIGKILL');
    fs.rmSync(temp, { recursive: true, force: true });
  });
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => process.exit(2));

  const start = (id) => {
    const dir = path.join(temp, String(id));
    fs.rmSync(dir, { recursive: true, force: true });
    fs.cpSync(ROOT, dir, {
      recursive: true,
      filter: (from) => !NOT_COPIED.has(path.relative(ROOT, from)),
    });
    fs.symlinkSync(
      path.join(ROOT, 'node_modules'),
      path.join(dir, 'node_modules'),
      'junction',
    );
    const cache = path.join(temp, `cache-${id}`);
    const child = fork(SELF, ['--worker', dir, cache, ...specs], {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    children.add(child);
    child.on('exit', () => children.delete(child));
    return child;
  };
  const ask = (child, mutant) =>
    new Promise((resolve) => {
      const done = (result) => {
        clearTimeout(timer);
        child.off('message', done).off('exit', died);
        resolve(result);
      };
      const died = () => done({ failed: [], died: true });
      const timer = setTimeout(() => child.kill('SIGKILL'), TIMEOUT_MS);
      child.on('message', done).on('exit', died);
      child.send(mutant);
    });

  const queue = [...mutants];
  const bad = [];
  const runWorker = async (id) => {
    let child = start(id);
    const base = await ask(child, null);
    if (base.died || base.crashed || base.failed.length || !base.total)
      fail(`the specs must pass before mutating: ${JSON.stringify(base)}`);
    for (let mutant; (mutant = queue.shift());) {
      const { failed, crashed, died } = await ask(child, mutant);
      let result = `killed by ${failed.length}: ${failed[0]}`;
      if (died) result = 'killed: the run crashed or never ended';
      else if (crashed) result = 'INVALID: the spec no longer loads';
      else if (!failed.length) result = 'SURVIVED';
      if (/^[A-Z]/.test(result)) bad.push(mutant.name);
      console.log(`${mutant.name}: ${result}`);
      if (died) child = start(id);
    }
    child.kill();
  };
  await Promise.all(
    Array.from({ length: Math.min(workers, mutants.length) }, (_, id) =>
      runWorker(id),
    ),
  );
  console.log(
    `\n${mutants.length - bad.length} of ${mutants.length} mutants killed`,
  );
  if (bad.length) console.log(`Not killed: ${bad.join(', ')}`);
  process.exit(bad.length ? 1 : 0);
};

if (process.argv[2] === '--worker') {
  const [dir, cache, ...specs] = process.argv.slice(3);
  work(dir, cache, specs);
} else {
  await main();
}
