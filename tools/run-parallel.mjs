/**
 * Runs npm scripts in parallel. Each script's output is held back and printed in
 * one piece when it ends, so the logs do not interleave. Exits with 1 if any
 * script fails.
 *
 *   node tools/run-parallel.mjs typecheck:src typecheck:tests lint test
 */
import { spawn } from 'node:child_process';

const scripts = process.argv.slice(2);
if (scripts.length === 0) {
  console.error('usage: node tools/run-parallel.mjs <npm script>...');
  process.exit(2);
}

// The scripts write to a pipe, so ask them for the colors a terminal would get.
const env =
  process.stdout.isTTY && !process.env.NO_COLOR
    ? { ...process.env, FORCE_COLOR: '1' }
    : process.env;
// In GitHub Actions, fold the output of scripts that passed.
const GITHUB = process.env.GITHUB_ACTIONS === 'true';

const run = (script) =>
  new Promise((resolve) => {
    const start = performance.now();
    const output = [];
    // A single command string lets the shell find npm (npm.cmd on Windows).
    const child = spawn(`npm run --silent ${script}`, { env, shell: true });
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('error', (e) => output.push(Buffer.from(`${e.stack}\n`)));
    // A null exit code means the script was killed by a signal: a failure.
    child.on('close', (code, signal) =>
      resolve({
        script,
        ok: code === 0,
        status: code === 0 ? 'passed' : `FAILED (exit ${code ?? signal})`,
        seconds: (performance.now() - start) / 1000,
        output: Buffer.concat(output).toString(),
      }),
    );
  });

const print = (r) => {
  const title = `${r.script} ${r.status} in ${r.seconds.toFixed(1)}s`;
  const body =
    r.output && !r.output.endsWith('\n') ? `${r.output}\n` : r.output;
  process.stdout.write(
    GITHUB && r.ok
      ? `::group::${title}\n${body}::endgroup::\n`
      : `\n> ${title}\n${body}`,
  );
  return r;
};

const results = await Promise.all(scripts.map((s) => run(s).then(print)));
const failed = results.filter((r) => !r.ok).map((r) => r.script);
if (failed.length) {
  console.log(`\nFailed: ${failed.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log(`\nPassed: ${scripts.join(', ')}`);
}
