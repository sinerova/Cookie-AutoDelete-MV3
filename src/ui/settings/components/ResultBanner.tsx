/**
 * Copyright (c) 2017-2025 Kenny Do and CAD Team (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/graphs/contributors)
 * Licensed under MIT (https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/blob/3.X.X-Branch/LICENSE)
 */
import * as React from 'react';

interface OwnProps {
  kind: 'danger' | 'success';
  onDismiss: () => void;
  text: string;
}

/** What came of an action, until it is clicked. Nothing while there is no text. */
const ResultBanner: React.FunctionComponent<OwnProps> = ({
  kind,
  onDismiss,
  text,
}) =>
  text === '' ? null : (
    <div onClick={onDismiss} className={`row alert alert-${kind} alertPreWrap`}>
      {text}
    </div>
  );

export default ResultBanner;
