/* eslint-disable shadcn/no-unknown-classes -- Login classes are defined in app/(payload)/custom.scss. */
'use client';

import { Banner, Button } from '@payloadcms/ui';
import { type SyntheticEvent, useState } from 'react';

type PasswordlessLoginClientProps = {
  redirectTo: string;
};

type ApiErrorPayload = {
  error?: string;
  message?: string;
};

async function readApiPayload(response: Response): Promise<ApiErrorPayload> {
  try {
    return (await response.json()) as ApiErrorPayload;
  } catch {
    return {};
  }
}

export function PasswordlessLoginClient({
  redirectTo,
}: PasswordlessLoginClientProps) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRequestOtp = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await readApiPayload(response);
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Could not send login code.');
        return;
      }
      setStatusMessage(
        data.message ??
          'If an account exists for this email address, a 6-digit login code has been sent.',
      );
      setStep('code');
    } catch {
      setErrorMessage('Network error while requesting login code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, email }),
      });
      const data = await readApiPayload(response);
      if (!response.ok) {
        setErrorMessage(data.error ?? 'Invalid or expired login code.');
        return;
      }
      window.location.assign(redirectTo);
    } catch {
      setErrorMessage('Network error while verifying login code.');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'code') {
    return (
      <form
        className="passwordless-login"
        onSubmit={(event) => {
          void handleVerifyOtp(event);
        }}
      >
        {statusMessage ? (
          <Banner type="info">
            <span role="status">{statusMessage}</span>
          </Banner>
        ) : null}
        <div className="passwordless-login__field">
          <label htmlFor="otp-code">6-digit login code</label>
          <input
            className="passwordless-login__input"
            autoComplete="one-time-code"
            id="otp-code"
            inputMode="numeric"
            maxLength={6}
            name="code"
            onChange={(event) => setCode(event.target.value)}
            pattern="\d{6}"
            required
            type="text"
            value={code}
          />
        </div>
        {errorMessage ? (
          <Banner type="error">
            <span role="alert">{errorMessage}</span>
          </Banner>
        ) : null}
        <div className="passwordless-login__actions">
          <Button disabled={submitting} type="submit">
            {submitting ? 'Verifying…' : 'Verify & log in'}
          </Button>
          <Button
            buttonStyle="secondary"
            disabled={submitting}
            onClick={() => {
              setStep('email');
              setCode('');
              setErrorMessage(null);
            }}
            type="button"
          >
            Back
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="passwordless-login"
      onSubmit={(event) => {
        void handleRequestOtp(event);
      }}
    >
      <div className="passwordless-login__field">
        <label htmlFor="otp-email">Email</label>
        <input
          className="passwordless-login__input"
          autoComplete="email"
          id="otp-email"
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </div>
      {errorMessage ? (
        <Banner type="error">
          <span role="alert">{errorMessage}</span>
        </Banner>
      ) : null}
      <div>
        <Button disabled={submitting} type="submit">
          {submitting ? 'Sending…' : 'Send login code'}
        </Button>
      </div>
    </form>
  );
}
