/**
 * Repository rules that used to live as prose in CLAUDE.md. Each test fails with
 * a message that says what to fix, so the rule does not need to be written down.
 */

import fs from 'node:fs';
import path from 'node:path';
import * as Actions from '../src/redux/Actions';
import { initialState } from '../src/redux/State';
import { actions } from '../src/redux/Store';
import { SettingID } from '../src/typings/Enums';

const SRC = path.resolve(__dirname, '..', 'src');

const walk = (dir: string): string[] =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
    );

const sourceFiles = (sub = '') =>
  walk(path.join(SRC, sub)).filter((f) => /\.(ts|tsx)$/.test(f));

describe('repo rules', () => {
  it('registers in the `actions` map (Store.ts) every action creator the UI imports from Actions.ts', () => {
    const imported = new Set<string>();
    for (const file of sourceFiles('ui')) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(
        /import\s*\{([^}]*)\}\s*from\s*'(?:\.\.\/)+redux\/Actions'/g,
      )) {
        m[1]
          .split(',')
          .map((s) => s.trim().split(/\s+as\s+/)[0])
          .filter(Boolean)
          .forEach((n) => imported.add(n));
      }
    }
    expect(imported.size).toBeGreaterThan(0);
    const registered = new Set(Object.keys(actions));
    const problems: string[] = [];
    for (const name of imported) {
      const creator = (Actions as Record<string, unknown>)[name];
      if (typeof creator !== 'function') {
        problems.push(`${name}: not an export of Actions.ts`);
        continue;
      }
      const action = (creator as (p?: unknown) => any)({});
      if (typeof action !== 'object' || !action?.type) {
        problems.push(
          `${name}: the UI must dispatch a plain action, not a thunk. Use its *UI creator`,
        );
      } else if (!registered.has(action.type)) {
        problems.push(
          `${name}: type ${action.type} is missing from \`actions\` in src/redux/Store.ts`,
        );
      }
    }
    expect(problems).toEqual([]);
  });

  it('gives every SettingID a default in initialState, under its own name', () => {
    const problems: string[] = [];
    for (const id of Object.values(SettingID)) {
      const setting = initialState.settings[id];
      if (!setting) problems.push(`${id}: no default in src/redux/State.ts`);
      else if (setting.name !== id)
        problems.push(`${id}: default is named ${setting.name}`);
    }
    for (const id of Object.keys(initialState.settings)) {
      if (!Object.values<string>(SettingID).includes(id))
        problems.push(`${id}: in initialState but not in SettingID`);
    }
    expect(problems).toEqual([]);
  });

  it('mocks in __tests__/setup.js every browser.<api>.<fn>() the source calls', () => {
    const mocked = (browser as any) ?? {};
    const missing = new Set<string>();
    for (const file of sourceFiles()) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(
        /\bbrowser\.(\w+)(?:\?)?\.(\w+)(?:\.(\w+))?\s*\??\.?\(/g,
      )) {
        const [, api, member, sub] = m;
        // storage.<area>.get(...) etc. are mocked per area
        const target = sub
          ? mocked[api]?.[member]?.[sub]
          : mocked[api]?.[member];
        if (typeof target !== 'function')
          missing.add(`browser.${api}.${member}${sub ? `.${sub}` : ''}`);
      }
    }
    expect([...missing].sort()).toEqual([]);
  });
});
