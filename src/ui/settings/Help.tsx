// SPDX-License-Identifier: MIT
import { Icon } from '../components/Icon';

export const WIKI =
  'https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/wiki';

/** A link to a heading of the documentation. */
export const Help = ({ anchor }: { anchor: string }) => (
  <a
    className="tooltipCustom"
    href={`${WIKI}/Documentation#${anchor}`}
    rel="help noreferrer noopener"
    target="_blank"
  >
    <Icon icon="circle-question" size="lg" />
  </a>
);
