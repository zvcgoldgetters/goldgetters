const DEFAULT_EXCERPT_LENGTH = 150;
const WORD_BOUNDARY_THRESHOLD = 0.65;
const DEFAULT_WORDS_PER_MINUTE = 200;

export type RichTextNode = {
  text?: string;
  type?: string;
  children?: RichTextNode[];
};

/** Validate an external rich-text value before using it as a structural node. */
export function adaptRichText(value: unknown): RichTextNode {
  if (typeof value === 'string') {
    return { text: value };
  }
  if (Array.isArray(value)) {
    return { type: 'root', children: value.map(adaptRichText) };
  }
  if (typeof value !== 'object' || value === null) {
    return {};
  }
  const node: Record<string, unknown> = Object.fromEntries(
    Object.entries(value),
  );
  if (typeof node.text === 'string') {
    return { text: node.text };
  }
  const fallbackChildren = node.root === undefined ? [] : [node.root];
  const children: unknown[] = Array.isArray(node.children)
    ? node.children
    : fallbackChildren;
  return {
    type: typeof node.type === 'string' ? node.type : undefined,
    children: children.map(adaptRichText),
  };
}

/** Extract readable text from validated rich-text data. */
export function plainTextFromRichText(node: RichTextNode): string {
  if (node.text !== undefined) {
    return node.text;
  }
  const isBlockNode = [
    'root',
    'paragraph',
    'heading',
    'list',
    'listitem',
    'quote',
  ].includes(node.type ?? '');
  return (node.children ?? [])
    .map(plainTextFromRichText)
    .join(isBlockNode ? ' ' : '');
}

/** Estimate reading time, with a one-minute minimum for short text. */
export function estimateReadingTimeMinutes(
  text: string,
  wordsPerMinute = DEFAULT_WORDS_PER_MINUTE,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wordsPerMinute));
}

/** Create a compact excerpt, preferring a nearby word boundary. */
export function createExcerpt(
  text: string,
  maximumLength = DEFAULT_EXCERPT_LENGTH,
): string {
  if (text.length <= maximumLength) {
    return text;
  }

  const cutAt = maximumLength - 1;
  const wordBoundary = text.lastIndexOf(' ', cutAt);
  const excerpt = text.slice(
    0,
    wordBoundary > maximumLength * WORD_BOUNDARY_THRESHOLD
      ? wordBoundary
      : cutAt,
  );
  return `${excerpt.trimEnd()}…`;
}
