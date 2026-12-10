/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Icon from '../../src/ui/common_components/Icon';

describe('Icon', () => {
  it('should draw an inline SVG that assistive technology skips', () => {
    expect(renderToStaticMarkup(createElement(Icon, { icon: 'bars' }))).toMatch(
      /^<svg aria-hidden="true" focusable="false" role="img" class="svg-inline--fa" viewBox="0 0 448 512"><path fill="currentColor" d="M0 96C0 78\.3 [^"]+"><\/path><\/svg>$/,
    );
  });

  it('should add the large size class and the given style', () => {
    const svg = renderToStaticMarkup(
      createElement(Icon, {
        icon: 'square-check',
        size: 'lg',
        style: { marginRight: '5px' },
      }),
    );
    expect(svg).toContain('class="svg-inline--fa fa-lg"');
    expect(svg).toContain('style="margin-right:5px"');
  });
});
