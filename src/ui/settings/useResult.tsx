// SPDX-License-Identifier: MIT
import { useState } from 'react';

/** What came of an action. An import can have both. */
interface Result {
  error?: string;
  success?: string;
}

/** Banners with the result of the last action. A click hides one. */
export const useResult = () => {
  const [result, setResult] = useState<Result>({});
  const banners = (
    <>
      {result.error && (
        <div
          className="row alert alert-danger alertPreWrap"
          onClick={() => setResult({ ...result, error: '' })}
        >
          {result.error}
        </div>
      )}
      {result.success && (
        <div
          className="row alert alert-success alertPreWrap"
          onClick={() => setResult({ ...result, success: '' })}
        >
          {result.success}
        </div>
      )}
    </>
  );
  return [banners, setResult] as const;
};
