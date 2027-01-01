// SPDX-License-Identifier: MIT
import { Icon } from './Icon';

/** A checkbox drawn with icons that also works with the keyboard. */
export const Checkbox = ({
  checked,
  id,
  onToggle,
  text,
}: {
  checked: boolean;
  id: string;
  onToggle: () => void;
  text: string;
}) => (
  <span
    aria-checked={checked}
    aria-labelledby={`${id}-label`}
    className="addHover"
    id={id}
    onClick={onToggle}
    onKeyDown={(e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      onToggle();
    }}
    role="checkbox"
    tabIndex={0}
  >
    <Icon
      icon={checked ? 'square-check' : 'square'}
      size="lg"
      style={{ marginRight: '5px' }}
    />
    <label id={`${id}-label`}>{text}</label>
  </span>
);
