// SPDX-License-Identifier: MIT
import type { Settings } from './settings';

/** WHITE keeps cookies. GREY keeps them until the browser restarts. */
export type ListType = 'WHITE' | 'GREY';

export type SiteDataType =
  'Cache' | 'IndexedDB' | 'LocalStorage' | 'ServiceWorkers';

/** An expression as it is added. What is missing comes from the defaults of its list. */
export interface ExpressionDraft {
  readonly expression: string;
  readonly listType: ListType;
  readonly storeId: string;
  /** False keeps only the cookies in cookieNames. */
  readonly cleanAllCookies?: boolean | undefined;
  readonly cleanSiteData?: readonly SiteDataType[];
  readonly cookieNames?: readonly string[];
}

export interface Expression extends ExpressionDraft {
  readonly id: string;
}

/** Cookie store => its expressions, WHITE before GREY, then by name. The first match decides. */
export type Lists = Readonly<Record<string, readonly Expression[]>>;

// Reasons are the names of their texts, and part of the saved log.
export type ReasonKeep = 'reasonKeep' | 'reasonKeepOpenTab';
export type ReasonClean =
  | 'reasonCADSiteDataCookie'
  | 'reasonCADSiteDataCookieRestart'
  | 'reasonCleanCookieExpired'
  | 'reasonCleanCookieExpiredRestart'
  | 'reasonCleanCookieName'
  | 'reasonCleanGreyList'
  | 'reasonCleanNoList'
  | 'reasonCleanStartupNoList';

/** A cookie with what the cleanup works out about it. Part of the saved log. */
export type PreparedCookie = Omit<
  browser.cookies.Cookie,
  'firstPartyDomain'
> & {
  firstPartyDomain?: string;
  hostname: string;
  mainDomain: string;
  /** The URL of the cookie. */
  preparedCookieDomain: string;
};

export interface CleanedCookie {
  readonly cookie: PreparedCookie;
  readonly expression?: Expression | undefined;
  readonly reason: ReasonClean;
}

export interface ActivityLog {
  /** Identifies the entry. */
  readonly dateTime: string;
  readonly recentlyCleaned: number;
  readonly storeIds: Readonly<Record<string, readonly CleanedCookie[]>>;
  readonly browsingDataCleanup?: Readonly<
    Partial<Record<SiteDataType, readonly string[]>>
  >;
  readonly siteDataCleaned: boolean;
}

export interface CleanupOptions {
  /** At the start of the browser: also clean what the greylist kept. */
  readonly greyCleanup: boolean;
  readonly ignoreOpenTabs: boolean;
}

export interface State {
  readonly activityLog: readonly ActivityLog[];
  /** Cookie store => name. Empty while support for containers is off. */
  readonly containerNames: Readonly<Record<string, string>>;
  readonly cookieDeletedCounterSession: number;
  readonly cookieDeletedCounterTotal: number;
  readonly lists: Lists;
  /** From browser.runtime.getPlatformInfo(). */
  readonly os: string | undefined;
  readonly settings: Settings;
}

/** What the popup and the settings page can ask of the background. */
export type Command =
  | {
      readonly type: 'addExpressions';
      readonly expressions: readonly ExpressionDraft[];
    }
  | { readonly type: 'updateExpression'; readonly expression: Expression }
  | {
      readonly type: 'removeExpression';
      readonly id: string;
      readonly storeId: string;
    }
  | { readonly type: 'removeList'; readonly storeId: string }
  | { readonly type: 'clearExpressions' }
  | { readonly type: 'updateSettings'; readonly settings: Partial<Settings> }
  | { readonly type: 'resetSettings' }
  | { readonly type: 'resetAll' }
  | { readonly type: 'resetCounters' }
  | { readonly type: 'removeActivity'; readonly dateTime: string }
  | { readonly type: 'clearActivities' }
  | { readonly type: 'cleanUp'; readonly options: CleanupOptions };

/** Everything that changes the state. */
export type Change =
  | Exclude<Command, { type: 'cleanUp' }>
  | { readonly type: 'sessionStarted'; readonly os: string }
  | {
      readonly type: 'containersChanged';
      readonly names: Readonly<Record<string, string>>;
    }
  | { readonly type: 'cleanedUp'; readonly log: ActivityLog };
