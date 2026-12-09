/**
 * Copyright (c) 2017-2022 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import * as React from 'react';

interface CheckboxProps {
  checked: boolean;
  id: string;
  onToggle: () => void;
  text: React.ReactNode;
}

/** A checkbox drawn with icons that also works with the keyboard. */
const Checkbox: React.FunctionComponent<CheckboxProps> = ({
  checked,
  id,
  onToggle,
  text,
}) => (
  <span
    id={id}
    className={'addHover'}
    role="checkbox"
    tabIndex={0}
    aria-checked={checked}
    aria-labelledby={`${id}-label`}
    onClick={onToggle}
    onKeyDown={(e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onToggle();
      }
    }}
  >
    <FontAwesomeIcon
      style={{ marginRight: '5px' }}
      size={'lg'}
      icon={['far', checked ? 'square-check' : 'square']}
      aria-hidden="true"
    />
    <label id={`${id}-label`}>{text}</label>
  </span>
);

export default Checkbox;
