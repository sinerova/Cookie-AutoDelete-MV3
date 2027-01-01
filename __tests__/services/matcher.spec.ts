import { getHostname } from '../../src/services/domains';
import {
  allMatches,
  expressionToRegExp,
  firstMatch,
  searchExpressions,
} from '../../src/services/matcher';

const rules = (...expressions: string[]) =>
  expressions.map((expression) => ({ expression }));
const texts = (found: readonly { expression: string }[]) =>
  found.map(({ expression }) => expression);

describe('an expression and a page', () => {
  it.each([
    ['example.com', 'https://example.com/'],
    ['example.com', 'https://www.example.com/'],
    ['*.example.com', 'https://example.com/'],
    ['*.example.com', 'https://a.b.example.com/'],
    ['git*b.com', 'https://github.com/'],
    ['*.git*b.com', 'https://sub.gitlab.com/'],
    ['/^git[hub]{3}.com$/', 'https://github.com/'],
    ['*', 'https://example.com/'],
    // What people type or paste.
    ['Example.com', 'https://example.com/'],
    [' example.com ', 'https://example.com/'],
    ['www.example.com', 'https://www.example.com/'],
    ['https://example.com/path?a=b', 'https://example.com/'],
    ['localhost:3000', 'http://localhost:3000/'],
    ['münchen.de', 'https://münchen.de/'],
    ['*.München.de', 'https://a.münchen.de/'],
    ['https://*.example.com/*', 'https://a.example.com/'],
    // IP addresses, in all their notations.
    ['10.0.0.1', 'http://10.0.0.1:81/'],
    ['http://10.0.0.1:81/', 'http://10.0.0.1/'],
    ['10.0.0.0/8', 'http://10.1.2.3/'],
    ['0x7f.1', 'http://127.0.0.1/'],
    ['::ffff:1.2.3.4', 'http://1.2.3.4/'],
    ['1.2.3.4', 'http://[::ffff:1.2.3.4]/'],
    ['[::1]', 'http://[::1]/'],
    ['2001:0db8::1', 'http://[2001:db8::1]/'],
    ['fd12:3456:7890:1::/64', 'http://[fd12:3456:7890:1:5555::]/'],
    // As the popup adds it.
    ['file:///C:/my\\(folder\\)', 'file:///C:/my(folder)/a.html'],
  ])('%p matches %p', (expression, url) => {
    const [rule] = rules(expression);
    expect(firstMatch([rule], getHostname(url))).toBe(rule);
  });

  it.each([
    ['example.com', 'https://a.example.com/'],
    ['example.com', 'https://badexample.com/'],
    ['*.example.com', 'https://badexample.com/'],
    ['*.example.com', 'https://example.com.evil.org/'],
    ['*.www.example.com', 'https://example.com/'],
    ['/^Example/', 'https://example.com/'],
    ['/abc(x/', 'https://abc.com/'],
    ['10.0.0.0/8', 'http://11.0.0.1/'],
    ['10.0.0.0/8', 'http://[2001:db8::1]/'],
    ['::/0', 'http://10.0.0.1/'],
    ['192.168.10.256/22', 'http://192.168.10.1/'],
    ['*', 'about:blank'],
  ])('%p does not match %p', (expression, url) => {
    expect(firstMatch(rules(expression), getHostname(url))).toBeUndefined();
  });
});

describe('a list', () => {
  const list = rules(
    '*.white.com',
    '/^regex\\..*$/',
    '10.0.0.0/8',
    'exact.com',
    'sub.white.com',
    'regex.org',
    '10.1.2.3',
    '/^exact\\.com$/',
    '*.white.com',
  );

  it.each([
    ['sub.white.com', [0, 4, 8]],
    ['regex.org', [1, 5]],
    ['10.1.2.3', [2, 6]],
    ['exact.com', [3, 7]],
    ['other.com', []],
  ])('finds the rules for %p in order, whatever their kind', (host, found) => {
    expect(allMatches(list, host)).toEqual(found.map((i) => list[i]));
    // The first one decides.
    expect(firstMatch(list, host)).toBe(list[found[0]]);
  });

  it('is compiled once, and again when it is replaced', () => {
    expect(firstMatch(list, 'exact.com')).toBe(list[3]);
    const compile = jest.spyOn(global, 'RegExp');
    firstMatch(list, 'regex.net');
    allMatches(list, 'a.white.com');
    expect(compile).not.toHaveBeenCalled();
    compile.mockRestore();
    expect(firstMatch(rules('other.com'), 'exact.com')).toBeUndefined();
  });

  it('stays fast with thousands of rules', () => {
    const many = rules(
      ...Array.from({ length: 5000 }, (_, i) =>
        i % 2 ? `*.site${i}.com` : `site${i}.com`,
      ),
    );
    firstMatch(many, 'warm.up');
    const start = performance.now();
    for (let i = 0; i < 5000; i++)
      expect(firstMatch(many, `site${i}.com`)).toBe(many[i]);
    // A scan of the whole list for each takes many times longer.
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('searchExpressions', () => {
  const list = rules(
    '*.github.com',
    'example.com',
    'git*b.com',
    '/^custom-[0-9]+\\.org$/',
    '/abc(x/',
    '192.168.10.0/24',
    'file:///C:/my\\(folder\\)',
  );
  it.each([
    ['  ', texts(list)],
    ['EXAM', ['example.com']],
    ['abc', ['/abc(x/']],
    // A host shows the rules that match it.
    ['sub.GitHub.com', ['*.github.com']],
    ['github.com', ['*.github.com', 'git*b.com']],
    ['custom-42.org', ['/^custom-[0-9]+\\.org$/']],
    ['192.168.10.5', ['192.168.10.0/24']],
    ['file:///C:/my(folder)', ['file:///C:/my\\(folder\\)']],
    // An expression shows the rules that it matches.
    ['*.git', ['*.github.com', 'git*b.com']],
    ['/^exa/', ['example.com']],
    ['/com$/', ['*.github.com', 'example.com', 'git*b.com']],
    // Broken, or still being typed.
    ['/abc(', ['/abc(x/']],
    ['/a\\$/', []],
    ['nothing', []],
  ])('%p: %p', (query, found) => {
    expect(texts(searchExpressions(list, query))).toEqual(found);
  });
});

it.each([
  ['foo(bar).com', 'foo(bar).com', true],
  ['test\\d.com', 'test1.com', false],
  ['*.test*.com', 'sub.testcom.com', true],
])('expressionToRegExp(%p) on %p: %p', (expression, text, expected) => {
  expect(expressionToRegExp(expression).test(text)).toBe(expected);
});
