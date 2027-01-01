import {
  cleanupDomains,
  extractMainDomain,
  getHostname,
  isIP,
  isWebpage,
  localFileToRegex,
  trimDot,
} from '../../src/services/domains';

describe('getHostname', () => {
  it.each([
    ['https://en.wikipedia.org/wiki/Cat', 'en.wikipedia.org'],
    [
      'https://www1.scotiaonline.scotiabank.com/a.bns',
      'scotiaonline.scotiabank.com',
    ],
    ['https://wwws.mint.com', 'mint.com'],
    ['https://WWW.EXAMPLE.COM/Path', 'example.com'],
    // "www" is only a prefix when a whole domain follows.
    ['https://www.com', 'www.com'],
    ['https://www2.org', 'www2.org'],
    ['https://[2001:db8::1]:8443/path', '2001:db8::1'],
    ['file:///home/user/folder/file.html', 'file:///home/user/folder'],
    ['file:///C:/test.html', 'file:///C:'],
    ['chrome://newtab/', ''],
    ['https://', ''],
    ['test', ''],
    ['', ''],
    [undefined, ''],
  ])('%p: %p', (url, hostname) => {
    expect(getHostname(url)).toBe(hostname);
  });
});

describe('extractMainDomain', () => {
  it.each([
    ['sub.domain.com', 'domain.com'],
    ['.domain.com', 'domain.com'],
    ['.domain.com.', 'domain.com.'],
    ['local', 'local'],
    ['', ''],
    ['127.0.0.1', '127.0.0.1'],
    ['2001:db8::1', '2001:db8::1'],
    ['file:///home/user', 'file:///home/user'],
    ['sub.example.co.uk', 'example.co.uk'],
    ['sub.example.co.uk.', 'example.co.uk.'],
    ['.co.uk', 'co.uk'],
    ['a.example.ne.jp', 'example.ne.jp'],
    ['a.example.co.ck', 'example.co.ck'],
    ['sub.example.school.nz', 'example.school.nz'],
    // Names that look like the second level of a country.
    ['mail.qq.com', 'qq.com'],
    ['mail.ya.ru', 'ya.ru'],
    ['dev.hs.fi', 'hs.fi'],
    ['sub.example.notinsld.uk', 'notinsld.uk'],
  ])('%p: %p', (host, mainDomain) => {
    expect(extractMainDomain(host)).toBe(mainDomain);
  });
});

describe('cleanupDomains', () => {
  const withWww = [
    'example.com',
    '.example.com',
    'www.example.com',
    '.www.example.com',
  ];
  it.each([
    [' ', []],
    ['example.com', withWww],
    ['.example.com', withWww],
    ['www.example.com', ['www.example.com', '.www.example.com']],
    ['127.0.0.1', ['127.0.0.1']],
    ['::1', ['[::1]']],
    ['[::1]', ['[::1]']],
  ])('%p in Firefox: %p', (domain, expected) => {
    expect(cleanupDomains(domain)).toEqual(expected);
  });

  it.each([
    [
      '.example.com',
      [
        'http://example.com',
        'https://example.com',
        'http://www.example.com',
        'https://www.example.com',
      ],
    ],
    ['www.a.com', ['http://www.a.com', 'https://www.a.com']],
    ['127.0.0.1', ['http://127.0.0.1', 'https://127.0.0.1']],
    ['[::1]', ['http://[::1]', 'https://[::1]']],
  ])('%p in Chrome: %p', (domain, expected) => {
    world.isChrome = true;
    expect(cleanupDomains(domain)).toEqual(expected);
  });
});

it.each([
  ['192.168.1.1', true],
  ['2607:f8b0:4006:81a::200e', true],
  ['1.com', false],
  ['example.com', false],
  // Not how the URL parser writes one.
  ['0x7f.1', false],
  ['2130706433', false],
])('isIP(%p): %p', (host, expected) => {
  expect(isIP(host)).toBe(expected);
});

it.each([
  ['https://a.com', true],
  ['file:///home/a.html', true],
  ['moz-extension://id/a.html', false],
  ['about:blank', false],
  [undefined, false],
])('isWebpage(%p): %p', (url, expected) => {
  expect(isWebpage(url)).toBe(expected);
});

it('localFileToRegex escapes file paths only', () => {
  expect(localFileToRegex('file:///home/[u]ser')).toBe(
    'file:///home/\\[u\\]ser',
  );
  expect(localFileToRegex('*.example.com')).toBe('*.example.com');
});

it('trimDot takes the dots from both ends', () => {
  expect(trimDot('.example.com.')).toBe('example.com');
});
