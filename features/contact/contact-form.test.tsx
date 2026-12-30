import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { ContactForm } from './contact-form';
import { ContactIntro } from '@/features/contact/contact-intro';

const SECOND_CALL = 2;

const { getSiteKeyMock } = vi.hoisted(() => ({
  getSiteKeyMock: vi.fn(() => ''),
}));

vi.mock('@/lib/env/client', () => ({
  clientEnv: {
    get turnstileSiteKey() {
      return getSiteKeyMock();
    },
  },
}));

type TurnstileOptions = {
  sitekey: string;
  callback?: (token: string) => void;
  'error-callback'?: () => void;
  'expired-callback'?: () => void;
  'before-interactive-callback'?: () => void;
  'after-interactive-callback'?: () => void;
  size?: string;
  appearance?: string;
};

describe('ContactIntro', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders plain brand-ink H1 and concise single-line intro copy', () => {
    render(<ContactIntro />);

    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Praat met de club',
    });
    expect(heading.querySelector('.text-gold')).toBeNull();
    expect(
      screen.getByText(
        'Stel een vraag, vraag een vriendschappelijke wedstrijd aan of geef feedback over de website.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Reactie')).toBeNull();
    expect(screen.queryByText('Gebruik dit voor')).toBeNull();
  });
});

describe('ContactForm', () => {
  beforeEach(() => {
    getSiteKeyMock.mockReturnValue('');
    document.getElementById('cloudflare-turnstile-script')?.remove();
    vi.stubGlobal('turnstile', undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('defaults to Algemeen and updates helper text without moving focus or clearing inputs', () => {
    render(<ContactForm />);

    const nameInput = screen.getByLabelText(/^Naam/);
    fireEvent.change(nameInput, { target: { value: 'Robin' } });

    const algemeen = screen.getByRole('radio', { name: 'Algemeen' });
    const matchRequest = screen.getByRole('radio', {
      name: 'Wedstrijdaanvraag',
    });
    const website = screen.getByRole('radio', { name: 'Website' });

    expect((algemeen as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('Voor vragen over de club.')).toBeTruthy();

    matchRequest.focus();
    fireEvent.click(matchRequest);
    expect(document.activeElement).toBe(matchRequest);
    expect(
      screen.getByText(
        'Wilt u een vriendschappelijke wedstrijd spelen? Vermeld de naam van uw ploeg.',
      ),
    ).toBeTruthy();
    expect((nameInput as HTMLInputElement).value).toBe('Robin');

    website.focus();
    fireEvent.click(website);
    expect(document.activeElement).toBe(website);
    expect(
      screen.getByText(
        'Meld een probleem of geef een suggestie voor de website.',
      ),
    ).toBeTruthy();
    expect((nameInput as HTMLInputElement).value).toBe('Robin');
  });

  it('hides visual asterisks, links field errors via aria-describedby, and focuses first invalid field', async () => {
    render(<ContactForm />);

    const submit = screen.getByRole('button', { name: 'Verzend bericht' });
    const nameInput = screen.getByLabelText(/^Naam/);
    const emailInput = screen.getByLabelText(/^E-mailadres/);

    expect(nameInput.getAttribute('required')).not.toBeNull();
    expect(
      screen
        .getAllByText('*')
        .every((el) => el.getAttribute('aria-hidden') === 'true'),
    ).toBe(true);

    fireEvent.click(submit);

    await waitFor(() => {
      expect(document.activeElement).toBe(nameInput);
    });
    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    expect(nameInput.getAttribute('aria-describedby')).toBe('name-error');
    expect(screen.getByText('Vul uw naam in.')).toBeTruthy();
    expect(screen.getByText('Vul uw e-mailadres in.')).toBeTruthy();
    expect(screen.getByText('Vul een onderwerp in.')).toBeTruthy();
    expect(screen.getByText('Vul uw bericht in.')).toBeTruthy();

    fireEvent.change(nameInput, { target: { value: 'Robin' } });
    fireEvent.change(emailInput, { target: { value: 'test@localhost' } });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(document.activeElement).toBe(emailInput);
    });
    expect(emailInput.getAttribute('aria-describedby')).toBe('email-error');
    expect(screen.getByText('Vul een geldig e-mailadres in.')).toBeTruthy();
  });

  it('guards duplicate submits, preserves draft and category on API failure, and resets to Algemeen on success', async () => {
    const firstFetch = Promise.withResolvers<Response>();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(firstFetch.promise)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'OK' }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<ContactForm />);

    const nameInput = screen.getByLabelText(/^Naam/);
    const emailInput = screen.getByLabelText(/^E-mailadres/);
    const matchRadio = screen.getByRole('radio', { name: 'Wedstrijdaanvraag' });
    const subjectInput = screen.getByLabelText(/^Onderwerp/);
    const messageInput = screen.getByLabelText(/^Bericht/);
    const submit = screen.getByRole('button', { name: 'Verzend bericht' });

    fireEvent.change(nameInput, { target: { value: 'Test Speler' } });
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.click(matchRadio);
    fireEvent.change(subjectInput, { target: { value: 'Oefenmatch' } });
    fireEvent.change(messageInput, { target: { value: 'FC Voorbeeld' } });

    submit.focus();
    fireEvent.click(submit);
    fireEvent.click(submit);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(submit.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(submit);
    expect(
      screen.getAllByText('Bezig met verzenden...').length,
    ).toBeGreaterThan(0);

    act(() => {
      firstFetch.resolve(
        new Response(JSON.stringify({ error: 'boom' }), { status: 500 }),
      );
    });

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'Uw bericht kon niet worden verzonden. Probeer het opnieuw.',
      );
    });
    expect((nameInput as HTMLInputElement).value).toBe('Test Speler');
    expect((emailInput as HTMLInputElement).value).toBe('test@example.com');
    expect((matchRadio as HTMLInputElement).checked).toBe(true);
    expect((subjectInput as HTMLInputElement).value).toBe('Oefenmatch');
    expect((messageInput as HTMLTextAreaElement).value).toBe('FC Voorbeeld');

    fireEvent.click(submit);

    await waitFor(() => {
      const successStatus = screen
        .getAllByRole('status')
        .find((el) =>
          el.textContent?.includes(
            'We hebben uw bericht goed ontvangen. U hoeft het niet opnieuw te verzenden. We nemen zo snel mogelijk contact met u op.',
          ),
        );
      expect(successStatus).toBeTruthy();
    });
    expect(fetchMock).toHaveBeenCalledTimes(SECOND_CALL);
    const secondBody = fetchMock.mock.calls[1]?.[1]?.body;
    expect(
      JSON.parse(typeof secondBody === 'string' ? secondBody : '{}'),
    ).toMatchObject({
      category: 'wedstrijdaanvraag',
    });
    expect((nameInput as HTMLInputElement).value).toBe('');
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: 'Algemeen' }).checked,
    ).toBe(true);
    expect(document.activeElement).toBe(submit);
  });

  it.each(['before', 'after'] as const)(
    'retries a failed Turnstile script on return when it failed %s leaving',
    (failureTiming) => {
      getSiteKeyMock.mockReturnValue('1x00000000000000000000AA');
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const scriptId = 'cloudflare-turnstile-script';
      const view = render(<ContactForm />);
      const firstScript = document.getElementById(scriptId);
      expect(firstScript).toBeInstanceOf(HTMLScriptElement);

      if (failureTiming === 'before' && firstScript) {
        fireEvent.error(firstScript);
        expect(
          screen.getByRole('heading', { level: 3, name: 'Verificatie' }),
        ).toBeTruthy();
        expect(
          screen.getByText(
            'De verificatie kon niet geladen worden. Probeer opnieuw of schakel blokkering uit.',
          ),
        ).toBeTruthy();
      }
      view.rerender(<div>Another page</div>);
      if (failureTiming === 'after' && firstScript) {
        fireEvent.error(firstScript);
      }
      expect(document.getElementById(scriptId)).toBeNull();

      view.rerender(<ContactForm />);
      const retryScript = document.getElementById(scriptId);
      if (!retryScript) {
        throw new Error('Expected a new Turnstile script on return');
      }
      expect(retryScript).not.toBe(firstScript);
      const renderWidget = vi.fn(() => 'retry-widget');
      const remove = vi.fn();
      vi.stubGlobal('turnstile', {
        render: renderWidget,
        remove,
        reset: vi.fn(),
      });
      fireEvent.load(retryScript);
      expect(renderWidget).toHaveBeenCalledOnce();

      view.rerender(<div>Another page</div>);
      expect(remove).toHaveBeenCalledExactlyOnceWith('retry-widget');
      expect(document.getElementById(scriptId)).toBe(retryScript);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('hides Turnstile UI until interaction or error, and handles expiry and 400 token retry without losing input', async () => {
    getSiteKeyMock.mockReturnValue('1x00000000000000000000AA');

    const renderMock = vi.fn<
      (container: string | HTMLElement, options: TurnstileOptions) => string
    >(() => 'widget-1');
    const resetMock = vi.fn();
    const removeMock = vi.fn();
    vi.stubGlobal('turnstile', {
      render: renderMock,
      reset: resetMock,
      remove: removeMock,
    });

    const existingScript = document.createElement('script');
    existingScript.setAttribute('id', 'cloudflare-turnstile-script');
    document.body.appendChild(existingScript);

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: 'Ongeldige Turnstile verificatie' }),
          { status: 400 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<ContactForm />);

    const nameInput = screen.getByLabelText(/^Naam/);
    const emailInput = screen.getByLabelText(/^E-mailadres/);
    const websiteRadio = screen.getByRole('radio', { name: 'Website' });
    const subjectInput = screen.getByLabelText(/^Onderwerp/);
    const messageInput = screen.getByLabelText(/^Bericht/);
    const submit = screen.getByRole('button', { name: 'Verzend bericht' });

    expect(
      screen.queryByRole('heading', { level: 3, name: 'Verificatie' }),
    ).toBeNull();
    expect(screen.queryByRole('group', { name: 'Verificatie' })).toBeNull();
    expect(screen.queryByText('Verificatie laden...')).toBeNull();

    fireEvent.change(nameInput, { target: { value: 'Robin' } });
    fireEvent.change(emailInput, { target: { value: 'robin@example.com' } });
    fireEvent.click(websiteRadio);
    fireEvent.change(subjectInput, { target: { value: 'Bug' } });
    fireEvent.change(messageInput, { target: { value: 'Knop op mobiel' } });

    expect(renderMock).toHaveBeenCalledTimes(1);
    const capturedOptions = renderMock.mock.calls[0]?.[1];
    expect(capturedOptions).toBeDefined();
    expect(capturedOptions.appearance).toBe('interaction-only');

    act(() => {
      capturedOptions['before-interactive-callback']?.();
    });
    expect(
      screen.getByRole('heading', { level: 3, name: 'Verificatie' }),
    ).toBeTruthy();
    act(() => {
      capturedOptions['after-interactive-callback']?.();
    });
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Verificatie' }),
    ).toBeNull();
    expect(renderMock).toHaveBeenCalledTimes(1);

    fireEvent.click(submit);
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 3, name: 'Verificatie' }),
      );
    });
    expect(screen.getByText('Voltooi de verificatie.')).toBeTruthy();

    act(() => {
      capturedOptions.callback?.('tok-1');
    });
    expect(
      screen.queryByRole('heading', { level: 3, name: 'Verificatie' }),
    ).toBeNull();

    act(() => {
      capturedOptions['expired-callback']?.();
    });
    expect(
      screen.getByText('De verificatie is niet gelukt. Probeer opnieuw.'),
    ).toBeTruthy();
    expect((nameInput as HTMLInputElement).value).toBe('Robin');
    expect((websiteRadio as HTMLInputElement).checked).toBe(true);

    act(() => {
      capturedOptions.callback?.('tok-2');
    });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { level: 3, name: 'Verificatie' }),
      );
    });
    expect(resetMock).toHaveBeenCalledWith('widget-1');
    expect(
      screen.getByText('De verificatie is niet gelukt. Probeer opnieuw.'),
    ).toBeTruthy();
    expect((nameInput as HTMLInputElement).value).toBe('Robin');
    expect((websiteRadio as HTMLInputElement).checked).toBe(true);
  });
});
