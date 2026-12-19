import React from 'react';
import {
  BodyText,
  DisplayTitle,
  EditorialBlockquote,
  EditorialLink,
  EditorialList,
} from '@/components/goldgetters/design/typography';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';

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

export function isSafeHref(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  // Browsers and URL parsers can discard embedded ASCII controls while
  // normalizing a URL. Reject them before parsing so obfuscated schemes and
  // malformed relative paths never become active links.
  // eslint-disable-next-line no-control-regex -- Reject control characters before URL normalization.
  if (/[\u0000-\u001f\u007f-\u009f]/u.test(rawUrl)) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null;
  }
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
        <BodyText key={key} size="base">
          {renderChildren(node.children, key)}
        </BodyText>
      );
    case 'heading': {
      const tag = node.tag === 'h2' || node.tag === 'h3' ? node.tag : 'h4';
      const HeadingTag = tag;
      return (
        <DisplayTitle key={key} asChild size="panel">
          <HeadingTag>{renderChildren(node.children, key)}</HeadingTag>
        </DisplayTitle>
      );
    }
    case 'quote':
      return (
        <EditorialBlockquote key={key}>
          <BodyText size="base" tone="muted">
            {renderChildren(node.children, key)}
          </BodyText>
        </EditorialBlockquote>
      );
    case 'list':
      return (
        <EditorialList key={key} ordered={node.listType === 'number'}>
          {renderChildren(node.children, key)}
        </EditorialList>
      );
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
        <EditorialLink
          key={key}
          href={href}
          rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
        >
          {renderChildren(node.children, key)}
        </EditorialLink>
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
  return <GoldgettersStack gap="md">{children}</GoldgettersStack>;
}
