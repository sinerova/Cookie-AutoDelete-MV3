// SPDX-License-Identifier: MIT
import { logFailure } from '../../services/log';
import { showPage } from '../page';
import { SettingsPage } from './SettingsPage';

logFailure(showPage(<SettingsPage />), 'Could not open the settings');
