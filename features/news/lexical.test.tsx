import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LexicalRichText } from './lexical';

describe('LexicalRichText', () => {
  it('renders paragraphs, line breaks, formatted text, and safe links while stripping unsafe URLs', () => {
    const content = {
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Bold', format: 1 },
              { type: 'linebreak' },
              {
                type: 'link',
                fields: { url: 'https://goldgetters.be/nieuws' },
                children: [{ type: 'text', text: 'Safe link', format: 0 }],
              },
              {
                type: 'link',
                fields: { url: 'javascript:alert(1)' },
                children: [{ type: 'text', text: 'Blocked link', format: 0 }],
              },
            ],
          },
        ],
      },
    };

    const { container } = render(<LexicalRichText content={content} />);

    expect(screen.getByText('Bold').tagName).toBe('STRONG');
    expect(container.querySelector('br')).not.toBeNull();
    const safeLink = screen.getByRole('link', { name: 'Safe link' });
    expect(safeLink.getAttribute('href')).toBe('https://goldgetters.be/nieuws');
    expect(screen.queryByRole('link', { name: 'Blocked link' })).toBeNull();
    expect(screen.getByText('Blocked link')).toBeTruthy();
  });
});
