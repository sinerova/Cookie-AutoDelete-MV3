// SPDX-License-Identifier: MIT
import type { CSSProperties } from 'react';
import { Icon, type IconName } from './Icon';

interface ButtonProps {
  /** Write the classes out: PurgeCSS cannot see names that are put together. */
  className: string;
  icon: IconName;
  style?: CSSProperties;
  text?: string;
  /** The text, if there is none. */
  title?: string;
}

/** For the larger buttons of the settings page. */
export const LARGE = {
  height: 'max-content',
  padding: '0.75em',
  width: 'max-content',
};

const Content = ({
  icon,
  text,
}: {
  icon: IconName;
  text: string | undefined;
}) => (
  <>
    <Icon icon={icon} style={text ? { marginRight: '5px' } : undefined} />
    {text}
  </>
);

export const IconButton = ({
  className,
  icon,
  onClick,
  style,
  text,
  title = text,
}: ButtonProps & { onClick: () => void }) => (
  <button
    className={`btn ${className}`}
    onClick={onClick}
    style={{ margin: '0 2px', ...style }}
    title={title}
    type="button"
  >
    <Content icon={icon} text={text} />
  </button>
);

/** A button that lets the user choose a JSON file. */
export const FileButton = ({
  className,
  icon,
  onFile,
  style,
  text,
  title = text,
}: ButtonProps & { onFile: (file: File) => void }) => (
  <label
    className={`btn ${className}`}
    style={{ cursor: 'pointer', margin: '0 2px', ...style }}
    title={title}
  >
    <Content icon={icon} text={text} />
    <input
      accept="application/json, .json"
      onChange={({ target }) => {
        const file = target.files?.[0];
        if (file) onFile(file);
        // So that the same file can be chosen again.
        target.value = '';
      }}
      style={{ display: 'none' }}
      type="file"
    />
  </label>
);
