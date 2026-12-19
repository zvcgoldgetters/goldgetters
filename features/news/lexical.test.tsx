import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { isSafeHref, LexicalRichText } from './lexical';

describe('isSafeHref', () => {
  it('allows relative paths and http(s) URLs while rejecting protocol-relative and backslash tricks', () => {
    expect(isSafeHref('/nieuws/archief')).toBe('/nieuws/archief');
    expect(isSafeHref('https://goldgetters.be/nieuws')).toBe(
      'https://goldgetters.be/nieuws',
    );
    expect(isSafeHref('http://example.com')).toBe('http://example.com/');
    expect(isSafeHref('//evil.example/phish')).toBeNull();
    expect(isSafeHref('/\\evil.example/phish')).toBeNull();
    expect(isSafeHref('javascript:alert(1)')).toBeNull();
    expect(isSafeHref('java\nscript:alert(1)')).toBeNull();
    expect(isSafeHref('java\tscript:alert(1)')).toBeNull();
    expect(isSafeHref('/news\n//evil.example')).toBeNull();
    expect(isSafeHref(null)).toBeNull();
  });
});

describe('LexicalRichText', () => {
  it('renders headings, quotes, lists, line breaks, formatted text, and safe links while stripping unsafe URLs', () => {
    const content = {
      root: {
        type: 'root',
        children: [
          {
            type: 'heading',
            tag: 'h2',
            children: [{ type: 'text', text: 'Section Heading', format: 0 }],
          },
          {
            type: 'heading',
            tag: 'h1',
            children: [{ type: 'text', text: 'Fallback Heading', format: 0 }],
          },
          {
            type: 'quote',
            children: [{ type: 'text', text: 'Quoted text', format: 2 }],
          },
          {
            type: 'list',
            listType: 'number',
            children: [
              {
                type: 'listitem',
                children: [{ type: 'text', text: 'First item', format: 8 }],
              },
            ],
          },
          {
            type: 'list',
            listType: 'bullet',
            children: [
              {
                type: 'listitem',
                children: [{ type: 'text', text: 'Bullet item', format: 16 }],
              },
            ],
          },
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Bold', format: 1 },
              { type: 'text', text: 123, format: 'invalid' },
              { type: 'linebreak' },
              {
                type: 'link',
                fields: { url: 'https://goldgetters.be/nieuws' },
                children: [{ type: 'text', text: 'Safe link', format: 0 }],
              },
              {
                type: 'link',
                url: '/nieuws/archief',
                children: [{ type: 'text', text: 'Relative link', format: 0 }],
              },
              {
                type: 'link',
                fields: { url: 'javascript:alert(1)' },
                children: [{ type: 'text', text: 'Blocked link', format: 0 }],
              },
              {
                type: 'link',
                fields: { url: 'not a valid url' },
                children: [{ type: 'text', text: 'Malformed link', format: 0 }],
              },
              {
                type: 'link',
                fields: { url: 42 },
                children: [
                  { type: 'text', text: 'Non-string link', format: 0 },
                ],
              },
            ],
          },
          {
            type: 'custom-unknown',
            children: [{ type: 'text', text: 'Fallback node', format: 0 }],
          },
        ],
      },
    };

    const { container } = render(<LexicalRichText content={content} />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Section Heading' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 4, name: 'Fallback Heading' }),
    ).toBeTruthy();
    expect(screen.getByText('Quoted text').tagName).toBe('EM');
    expect(container.querySelector('blockquote')).not.toBeNull();
    expect(container.querySelector('ol')).not.toBeNull();
    expect(container.querySelector('ul')).not.toBeNull();
    expect(screen.getByText('First item').tagName).toBe('U');
    expect(screen.getByText('Bullet item').tagName).toBe('CODE');
    expect(screen.getByText('Bold').tagName).toBe('STRONG');
    expect(container.querySelector('br')).not.toBeNull();

    const safeLink = screen.getByRole('link', { name: 'Safe link' });
    expect(safeLink.getAttribute('href')).toBe('https://goldgetters.be/nieuws');
    expect(safeLink.getAttribute('rel')).toBe('noopener noreferrer');

    const relativeLink = screen.getByRole('link', { name: 'Relative link' });
    expect(relativeLink.getAttribute('href')).toBe('/nieuws/archief');
    expect(relativeLink.getAttribute('rel')).toBeNull();

    expect(screen.queryByRole('link', { name: 'Blocked link' })).toBeNull();
    expect(screen.getByText(/Blocked link/)).toBeTruthy();
    expect(screen.getByText(/Malformed link/)).toBeTruthy();
    expect(screen.getByText(/Non-string link/)).toBeTruthy();
    expect(screen.getByText('Fallback node')).toBeTruthy();
  });

  it('returns null when content is empty or invalid', () => {
    const { container: emptyContainer } = render(
      <LexicalRichText content={null} />,
    );
    expect(emptyContainer.innerHTML).toBe('');

    const { container: emptyRoot } = render(
      <LexicalRichText content={{ root: { children: [] } }} />,
    );
    expect(emptyRoot.innerHTML).toBe('');
  });
});
