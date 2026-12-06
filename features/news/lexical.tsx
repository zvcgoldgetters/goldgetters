import React from 'react';

type LexicalNode = {
  type?: unknown;
  text?: unknown;
  format?: unknown;
  tag?: unknown;
  listType?: unknown;
  url?: unknown;
  fields?: { url?: unknown };
  children?: unknown;
};

const FORMAT_BOLD = 1;
const FORMAT_ITALIC = 2;
const FORMAT_UNDERLINE = 8;
const FORMAT_CODE = 16;

function isSafeHref(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function hasFormatBit(format: number, bit: number): boolean {
  return Math.floor(format / bit) % 2 === 1;
}

const FORMAT_WRAPPERS: readonly [
  number,
  (child: React.ReactNode) => React.ReactNode,
][] = [
  [FORMAT_CODE, (child) => <code>{child}</code>],
  [FORMAT_UNDERLINE, (child) => <u>{child}</u>],
  [FORMAT_ITALIC, (child) => <em>{child}</em>],
  [FORMAT_BOLD, (child) => <strong>{child}</strong>],
];

function renderTextNode(node: LexicalNode, key: string): React.ReactNode {
  const text = typeof node.text === 'string' ? node.text : '';
  const format = typeof node.format === 'number' ? node.format : 0;
  const element = FORMAT_WRAPPERS.reduce<React.ReactNode>(
    (acc, [bit, wrap]) => (hasFormatBit(format, bit) ? wrap(acc) : acc),
    text,
  );
  return <React.Fragment key={key}>{element}</React.Fragment>;
}

function renderChildren(
  rawChildren: unknown,
  prefix: string,
): React.ReactNode[] {
  if (!Array.isArray(rawChildren)) {
    return [];
  }
  return rawChildren.map((child, index) =>
    renderNode(child as LexicalNode, `${prefix}-${index}`),
  );
}

function renderNode(node: LexicalNode, key: string): React.ReactNode {
  switch (node.type) {
    case 'text':
      return renderTextNode(node, key);
    case 'linebreak':
      return <br key={key} />;
    case 'paragraph':
      return (
        <p key={key} className="leading-7 text-brand-ink/90">
          {renderChildren(node.children, key)}
        </p>
      );
    case 'heading': {
      const tag = node.tag === 'h2' || node.tag === 'h3' ? node.tag : 'h4';
      const HeadingTag = tag;
      return (
        <HeadingTag
          key={key}
          className="font-display text-xl uppercase text-brand-ink"
        >
          {renderChildren(node.children, key)}
        </HeadingTag>
      );
    }
    case 'quote':
      return (
        <blockquote
          key={key}
          className="border-l-2 border-brand-accent pl-4 italic text-brand-ink/80"
        >
          {renderChildren(node.children, key)}
        </blockquote>
      );
    case 'list': {
      const ListTag = node.listType === 'number' ? 'ol' : 'ul';
      const listClass =
        node.listType === 'number'
          ? 'list-decimal pl-6 space-y-1'
          : 'list-disc pl-6 space-y-1';
      return (
        <ListTag key={key} className={listClass}>
          {renderChildren(node.children, key)}
        </ListTag>
      );
    }
    case 'listitem':
      return <li key={key}>{renderChildren(node.children, key)}</li>;
    case 'link': {
      const href = isSafeHref(node.fields?.url ?? node.url);
      if (!href) {
        return (
          <React.Fragment key={key}>
            {renderChildren(node.children, key)}
          </React.Fragment>
        );
      }
      return (
        <a
          key={key}
          href={href}
          className="underline underline-offset-4 hover:text-brand-accent"
          rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
        >
          {renderChildren(node.children, key)}
        </a>
      );
    }
    default:
      return (
        <React.Fragment key={key}>
          {renderChildren(node.children, key)}
        </React.Fragment>
      );
  }
}

export function LexicalRichText({ content }: { content: unknown }) {
  const root =
    content && typeof content === 'object'
      ? (content as { root?: { children?: unknown } }).root
      : undefined;
  const children = renderChildren(root?.children, 'lexical');
  if (children.length === 0) {
    return null;
  }
  return <div className="space-y-4">{children}</div>;
}
