import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CopyLinkButton } from './copy-link-button';

describe('CopyLinkButton mobile touch targets', () => {
  it('renders a 44px tall button with a visible focus outline', () => {
    render(<CopyLinkButton />);

    const button = screen.getByRole('button', { name: 'Kopieer link' });
    expect(button.className).toContain('min-h-11');
    expect(button.className).toContain('focus-visible:outline-2');
  });
});
