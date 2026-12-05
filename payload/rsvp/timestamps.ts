/**
 * A complete sent timestamp must carry both a calendar date and a wall-clock
 * time. SQLite's `datetime()` happily accepts time-only values such as
 * `12:34` (it fills in 2000-01-01), while `new Date('12:34')` is invalid in
 * JavaScript. Accepting such a value in one layer but rejecting it in another
 * leaves an RSVP event that looks open but cannot be answered, so every layer
 * uses this same definition.
 */
const completeTimestampPattern =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?$/;

export function isValidCompleteTimestamp(value: unknown): boolean {
  if (value instanceof Date) {
    return !Number.isNaN(value.getTime());
  }

  if (
    typeof value !== 'string' ||
    !completeTimestampPattern.test(value.trim())
  ) {
    return false;
  }

  return !Number.isNaN(new Date(value).getTime());
}
