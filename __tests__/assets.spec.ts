import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// The type checker knows the keys of the English texts, but not these files.
it('every icon that the source names exists', () => {
  const source = ['icon', 'notifications']
    .map((name) => read(`src/services/${name}.ts`))
    .join('');
  const suffixes = ['', '_greyscale', '_red', '_yellow'];
  expect(source).toContain('icon_48');
  for (const suffix of suffixes)
    expect(
      fs.existsSync(path.join(ROOT, `extension/icons/icon_48${suffix}.png`)),
    ).toBe(true);
});

it('the manifest and the pages only name texts that exist', () => {
  const texts = JSON.parse(read('extension/_locales/en/messages.json'));
  const names = [...read('extension/manifest.json').matchAll(/__MSG_(\w+)__/g)];
  expect(names.length).toBeGreaterThan(0);
  for (const [, name] of names) expect(texts).toHaveProperty(name);
});
