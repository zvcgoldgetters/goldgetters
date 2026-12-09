import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PasswordlessLogin,
  resolveSafeAdminRedirect,
} from './PasswordlessLogin';
import { PasswordlessLoginClient } from './PasswordlessLoginClient';

vi.mock('@payloadcms/ui', () => ({
  Banner: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Button: ({
    children,
    disabled,
    onClick,
    type,
  }: {
    children: ReactNode;
    disabled?: boolean;
    onClick?: () => void;
    type?: 'button' | 'submit' | 'reset';
  }) => (
    <button disabled={disabled} onClick={onClick} type={type ?? 'button'}>
      {children}
    </button>
  ),
}));

const HTTP_OK = 200;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

describe('PasswordlessLogin', () => {
  const assignSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('location', { assign: assignSpy });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders 2-step OTP login when users exist and handles request, back, error, and verify', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, message: 'Code sent.' }), {
          status: HTTP_OK,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: 'Invalid or expired login code.' }),
          {
            status: HTTP_UNAUTHORIZED,
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: HTTP_OK }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<PasswordlessLoginClient redirectTo="/admin" />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'editor@example.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send login code' }));

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Code sent.');
    });

    fireEvent.change(screen.getByLabelText('6-digit login code'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify & log in' }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Invalid or expired login code.',
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Verify & log in' }));
    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith('/admin');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      screen.getByRole('button', { name: 'Send login code' }),
    ).toBeTruthy();
  });

  it('rejects protocol-relative and cross-origin redirect targets', () => {
    expect(resolveSafeAdminRedirect('//evil.example')).toBe('/admin');
    expect(resolveSafeAdminRedirect('/\\evil.example')).toBe('/admin');
    expect(resolveSafeAdminRedirect('https://evil.example/admin')).toBe(
      '/admin',
    );
    expect(resolveSafeAdminRedirect('/admin/collections/news?limit=10')).toBe(
      '/admin/collections/news?limit=10',
    );

    expect(resolveSafeAdminRedirect('/admin/..//evil.test')).toBe('/admin');
    expect(resolveSafeAdminRedirect('/other')).toBe('/admin');
    const serverElement = PasswordlessLogin({
      searchParams: { redirect: '//evil.example' },
    } as never);
    render(serverElement);
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Send login code' }),
    ).toBeTruthy();
  });
});
