export type SafeSmtpErrorSummary = {
  errorCode?: string;
  responseCode?: number;
};

const SAFE_ERROR_CODE_PATTERN = /^[A-Z0-9_]{1,40}$/i;
const MIN_SMTP_RESPONSE_CODE = 100;
const MAX_SMTP_RESPONSE_CODE = 599;

export function extractSafeSmtpError(error: unknown): SafeSmtpErrorSummary {
  if (typeof error !== 'object' || error === null) {
    return {};
  }

  const candidate = error as {
    code?: unknown;
    responseCode?: unknown;
  };

  const errorCode =
    typeof candidate.code === 'string' &&
    SAFE_ERROR_CODE_PATTERN.test(candidate.code)
      ? candidate.code
      : undefined;

  const responseCode =
    typeof candidate.responseCode === 'number' &&
    Number.isInteger(candidate.responseCode) &&
    candidate.responseCode >= MIN_SMTP_RESPONSE_CODE &&
    candidate.responseCode <= MAX_SMTP_RESPONSE_CODE
      ? candidate.responseCode
      : undefined;

  return {
    ...(errorCode !== undefined ? { errorCode } : {}),
    ...(responseCode !== undefined ? { responseCode } : {}),
  };
}
