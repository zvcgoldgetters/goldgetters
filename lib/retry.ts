const FIRST_RETRY_DELAY_MS = 150;
const SECOND_RETRY_DELAY_MS = 400;
const TRANSIENT_RETRY_DELAYS_MS = [
  FIRST_RETRY_DELAY_MS,
  SECOND_RETRY_DELAY_MS,
] as const;
const MAX_ERROR_CAUSE_DEPTH = 5;

export function isTransientNetworkError(error: unknown, depth = 0): boolean {
  if (!(error instanceof Error) || depth >= MAX_ERROR_CAUSE_DEPTH) {
    return false;
  }

  const code =
    'code' in error && typeof error.code === 'string' ? error.code : '';
  if (
    code === 'UND_ERR_SOCKET' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    error.message.includes('fetch failed') ||
    error.message.includes('other side closed')
  ) {
    return true;
  }

  return 'cause' in error
    ? isTransientNetworkError(error.cause, depth + 1)
    : false;
}

export async function withTransientRetry<T>(
  operation: () => Promise<T>,
  attempt = 0,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    const delayMs = TRANSIENT_RETRY_DELAYS_MS.at(attempt);
    if (delayMs === undefined || !isTransientNetworkError(error)) {
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return withTransientRetry(operation, attempt + 1);
  }
}
