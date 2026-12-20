import { describe, expect, it } from 'vitest';
import {
  createExcerpt,
  estimateReadingTimeMinutes,
  plainTextFromRichText,
  adaptRichText,
} from './content-formatting';

describe('plainTextFromRichText', () => {
  it('joins block text while preserving inline text', () => {
    expect(
      plainTextFromRichText(
        adaptRichText({
          root: {
            type: 'root',
            children: [
              {
                type: 'paragraph',
                children: [{ text: 'First' }, { text: ' bit' }],
              },
              { type: 'paragraph', children: [{ text: 'Second' }] },
            ],
          },
        }),
      ),
    ).toBe('First  bit Second');
  });

  it('ignores malformed children while preserving valid nested text', () => {
    const value = {
      root: {
        type: 'root',
        children: [
          null,
          42,
          { type: 17, children: [{ text: 'safe' }, { text: false }] },
        ],
      },
    };
    expect(plainTextFromRichText(adaptRichText(value)).trim()).toBe('safe');
  });

  it('returns an empty string for unsupported values', () => {
    expect(plainTextFromRichText(adaptRichText(null))).toBe('');
    expect(plainTextFromRichText(adaptRichText(42))).toBe('');
  });
});

describe('estimateReadingTimeMinutes', () => {
  it('uses the supplied pace and keeps a one-minute minimum', () => {
    expect(estimateReadingTimeMinutes('one two three', 2)).toBe(2);
    expect(estimateReadingTimeMinutes('short text')).toBe(1);
    expect(estimateReadingTimeMinutes('')).toBe(1);
  });
});

describe('createExcerpt', () => {
  it('leaves short text untouched and truncates on a nearby word boundary', () => {
    expect(createExcerpt('Short copy', 12)).toBe('Short copy');
    expect(createExcerpt('one two three four five six', 15)).toBe(
      'one two three…',
    );
  });

  it('uses the length boundary when no nearby word boundary exists', () => {
    expect(createExcerpt('averylongwordwithoutspaces', 10)).toBe('averylong…');
  });
});
