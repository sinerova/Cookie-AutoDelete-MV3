export type ReduxConstants = ReduxAction['type'];

export type ReduxAction =
  | ADD_EXPRESSION
  | ADD_EXPRESSIONS
  | CLEAR_EXPRESSIONS
  | REMOVE_EXPRESSION
  | UPDATE_EXPRESSION
  | REMOVE_LIST
  | COOKIE_CLEANUP
  | ON_STARTUP
  | ADD_CACHE
  | INCREMENT_COOKIE_DELETED_COUNTER
  | RESET_COOKIE_DELETED_COUNTER
  | UPDATE_SETTING
  | UPDATE_SETTINGS
  | RESET_SETTINGS
  | ADD_ACTIVITY_LOG
  | CLEAR_ACTIVITY_LOG
  | REMOVE_ACTIVITY_LOG
  | RESET_ALL;

export type ADD_EXPRESSION = Readonly<{
  type: 'ADD_EXPRESSION';
  payload: Expression;
}>;
export type ADD_EXPRESSIONS = Readonly<{
  type: 'ADD_EXPRESSIONS';
  payload: ReadonlyArray<Expression>;
}>;
export type CLEAR_EXPRESSIONS = Readonly<{
  type: 'CLEAR_EXPRESSIONS';
}>;
export type REMOVE_EXPRESSION = Readonly<{
  type: 'REMOVE_EXPRESSION';
  payload: Expression | { id: string; storeId: string };
}>;
export type UPDATE_EXPRESSION = Readonly<{
  type: 'UPDATE_EXPRESSION';
  payload: Expression;
}>;
export type REMOVE_LIST = Readonly<{
  type: 'REMOVE_LIST';
  payload: keyof StoreIdToExpressionList;
}>;
export type COOKIE_CLEANUP = Readonly<{
  type: 'COOKIE_CLEANUP';
  payload: CleanupProperties;
}>;
export type ON_STARTUP = Readonly<{
  type: 'ON_STARTUP';
}>;
export type ADD_CACHE = Readonly<{
  type: 'ADD_CACHE';
  payload: { [k: string]: any };
}>;
export type INCREMENT_COOKIE_DELETED_COUNTER = Readonly<{
  type: 'INCREMENT_COOKIE_DELETED_COUNTER';
  payload: number;
}>;
export type RESET_COOKIE_DELETED_COUNTER = Readonly<{
  type: 'RESET_COOKIE_DELETED_COUNTER';
}>;
export type UPDATE_SETTING = Readonly<{
  type: 'UPDATE_SETTING';
  payload: Setting;
}>;
export type UPDATE_SETTINGS = Readonly<{
  type: 'UPDATE_SETTINGS';
  payload: ReadonlyArray<Setting>;
}>;
export type RESET_SETTINGS = Readonly<{
  type: 'RESET_SETTINGS';
}>;
export type RESET_ALL = Readonly<{
  type: 'RESET_ALL';
}>;
export type ADD_ACTIVITY_LOG = Readonly<{
  type: 'ADD_ACTIVITY_LOG';
  payload: ActivityLog;
}>;
export type REMOVE_ACTIVITY_LOG = Readonly<{
  type: 'REMOVE_ACTIVITY_LOG';
  payload: ActivityLog;
}>;
export type CLEAR_ACTIVITY_LOG = Readonly<{
  type: 'CLEAR_ACTIVITY_LOG';
}>;
