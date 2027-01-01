// SPDX-License-Identifier: MIT
import { logFailure } from '../../services/log';
import { showPage } from '../page';
import { Popup } from './Popup';

const getPopup = async () => {
  const active = { active: true, currentWindow: true };
  const [tab] = await browser.tabs.query(active);
  return tab ? <Popup tab={tab} /> : 'Loading';
};

logFailure(showPage(getPopup()), 'Could not open the popup');
