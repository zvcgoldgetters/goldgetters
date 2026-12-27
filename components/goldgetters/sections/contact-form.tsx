'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { TurnstileRef } from '@/components/turnstile';
import { Turnstile } from '@/components/turnstile';
import {
  ContactActionsRow,
  ContactCategoryFieldset,
  ContactCategoryHint,
  ContactCategoryLegend,
  ContactCategoryList,
  ContactCategoryOption,
  ContactFieldLabel,
  ContactInput,
  ContactLiveRegion,
  ContactRequiredMark,
  ContactStatusAlert,
  ContactSubmitButton,
  ContactTextarea,
  ContactVerificationBox,
  ContactVerificationHeading,
} from '@/components/goldgetters/design/contact-form-fields';
import { ContactFormNotice } from '@/components/goldgetters/design/contact-form-notice';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { Field, FieldError, FieldGroup } from '@/components/ui/field';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import {
  CONTACT_CATEGORIES,
  DEFAULT_CONTACT_CATEGORY,
  isValidContactEmail,
  type ContactCategory,
} from '@/lib/contact/categories';
import { clientEnv } from '@/lib/env/client';
import { nl } from '@/lib/i18n/nl';

interface FormData {
  name: string;
  email: string;
  category: ContactCategory;
  subject: string;
  message: string;
}

interface FormErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
  turnstile?: string;
}

type FocusTarget = keyof FormErrors;

const HTTP_BAD_REQUEST = 400;
const inFlightSubmissions = new WeakSet<object>();

const INITIAL_FORM_DATA: FormData = {
  name: '',
  email: '',
  category: DEFAULT_CONTACT_CATEGORY,
  subject: '',
  message: '',
};

const FIELD_FOCUS_ORDER: readonly FocusTarget[] = [
  'name',
  'email',
  'subject',
  'message',
  'turnstile',
];

function getFirstInvalidField(errors: FormErrors): FocusTarget | null {
  return FIELD_FOCUS_ORDER.find((field) => Boolean(errors[field])) ?? null;
}

function getCategoryHelperText(category: ContactCategory): string {
  return nl.contact.form.categories[category].hint;
}

function isTurnstileApiError(status: number, errorMessage: unknown): boolean {
  return (
    status === HTTP_BAD_REQUEST &&
    typeof errorMessage === 'string' &&
    /turnstile/i.test(errorMessage)
  );
}

async function readApiError(response: Response): Promise<unknown> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return body.error;
  } catch {
    return undefined;
  }
}

function getVerificationStatusText(
  turnstileReady: boolean,
  turnstileLoadError: boolean,
): string {
  if (turnstileLoadError) {
    return nl.contact.form.turnstileLoadError;
  }
  if (!turnstileReady) {
    return nl.contact.form.turnstileLoading;
  }
  return '';
}

export function ContactForm() {
  const [formData, setFormData] = useState<FormData>(INITIAL_FORM_DATA);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<
    'idle' | 'success' | 'error'
  >('idle');
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const [turnstileReady, setTurnstileReady] = useState(false);
  const [turnstileLoadError, setTurnstileLoadError] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{
    field: FocusTarget;
    count: number;
  } | null>(null);

  const submissionKeyRef = useRef<object>({});
  const turnstileRef = useRef<TurnstileRef>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const verificationHeadingRef = useRef<HTMLHeadingElement>(null);

  const siteKey = clientEnv.turnstileSiteKey;
  const shouldRenderTurnstile = Boolean(siteKey);

  useEffect(() => {
    if (!focusRequest) {
      return;
    }

    const targets: Record<FocusTarget, HTMLElement | null> = {
      name: nameRef.current,
      email: emailRef.current,
      subject: subjectRef.current,
      message: messageRef.current,
      turnstile: verificationHeadingRef.current,
    };

    targets[focusRequest.field]?.focus();
  }, [focusRequest]);

  const requestFocus = useCallback((field: FocusTarget) => {
    setFocusRequest((prev) => ({
      field,
      count: (prev?.count ?? 0) + 1,
    }));
  }, []);

  const handleTurnstileReady = useCallback(() => {
    setTurnstileReady(true);
    setTurnstileLoadError(false);
  }, []);

  const handleTurnstileLoadError = useCallback(() => {
    setTurnstileReady(false);
    setTurnstileLoadError(true);
  }, []);

  const handleTurnstileVerify = useCallback((token: string) => {
    setTurnstileToken(token);
    setErrors((prev) => ({
      ...prev,
      turnstile: undefined,
    }));
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileToken('');
    setErrors((prev) => ({
      ...prev,
      turnstile: nl.contact.form.turnstileError,
    }));
  }, []);

  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken('');
    setErrors((prev) => ({
      ...prev,
      turnstile: nl.contact.form.turnstileError,
    }));
  }, []);

  const validateForm = (): FormErrors => {
    const trimmedEmail = formData.email.trim();
    const emailError = (() => {
      if (!trimmedEmail) {
        return nl.contact.form.emailRequired;
      }
      if (!isValidContactEmail(trimmedEmail)) {
        return nl.contact.form.emailInvalid;
      }
      return undefined;
    })();

    return {
      ...(!formData.name.trim() ? { name: nl.contact.form.nameRequired } : {}),
      ...(emailError ? { email: emailError } : {}),
      ...(!formData.subject.trim()
        ? { subject: nl.contact.form.subjectRequired }
        : {}),
      ...(!formData.message.trim()
        ? { message: nl.contact.form.messageRequired }
        : {}),
      ...(shouldRenderTurnstile && !turnstileToken
        ? { turnstile: nl.contact.form.turnstileRequired }
        : {}),
    };
  };

  const resetTurnstileWidget = () => {
    setTurnstileToken('');
    turnstileRef.current?.reset();
  };

  const handleSubmit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (inFlightSubmissions.has(submissionKeyRef.current)) {
      return;
    }

    const newErrors = validateForm();
    setErrors(newErrors);

    const firstInvalid = getFirstInvalidField(newErrors);
    if (firstInvalid) {
      setSubmitStatus('idle');
      requestFocus(firstInvalid);
      return;
    }

    const submissionKey = submissionKeyRef.current;
    inFlightSubmissions.add(submissionKey);
    setIsSubmitting(true);
    setSubmitStatus('idle');
    const submittedToken = turnstileToken;

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          category: formData.category,
          subject: formData.subject,
          message: formData.message,
          turnstileToken: submittedToken,
        }),
      });

      if (!response.ok) {
        const apiError = await readApiError(response);

        if (submittedToken) {
          resetTurnstileWidget();
        }

        if (isTurnstileApiError(response.status, apiError)) {
          setErrors((prev) => ({
            ...prev,
            turnstile: nl.contact.form.turnstileError,
          }));
          requestFocus('turnstile');
          return;
        }

        setSubmitStatus('error');
        return;
      }

      setSubmitStatus('success');
      setFormData(INITIAL_FORM_DATA);
      setErrors({});
      resetTurnstileWidget();
    } catch {
      if (submittedToken) {
        resetTurnstileWidget();
      }
      setSubmitStatus('error');
    } finally {
      inFlightSubmissions.delete(submissionKey);
      setIsSubmitting(false);
    }
  };

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleCategoryChange = (category: ContactCategory) => {
    setFormData((prev) => ({ ...prev, category }));
  };

  const verificationStatusText = getVerificationStatusText(
    turnstileReady,
    turnstileLoadError,
  );

  return (
    <GoldgettersCard variant="default">
      <GoldgettersCardHeader>
        <GoldgettersStack gap="md">
          <SectionLabel>{nl.contact.form.label}</SectionLabel>
          <DisplayTitle asChild size="callout">
            <h2>{nl.contact.form.title}</h2>
          </DisplayTitle>
        </GoldgettersStack>
        <ContactFormNotice>{nl.contact.form.note}</ContactFormNotice>
        <Separator />
      </GoldgettersCardHeader>

      <GoldgettersCardContent>
        <form
          aria-busy={isSubmitting}
          noValidate
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
        >
          <GoldgettersStack gap="lg">
            <FieldGroup>
              <GoldgettersGrid gap="md" columns="twoSm">
                <Field
                  data-disabled={isSubmitting}
                  data-invalid={!!errors.name}
                >
                  <ContactFieldLabel htmlFor="name">
                    {nl.contact.form.nameLabel}
                    <ContactRequiredMark />
                  </ContactFieldLabel>
                  <ContactInput
                    ref={nameRef}
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    disabled={isSubmitting}
                    required
                    value={formData.name}
                    onChange={handleChange}
                    placeholder={nl.contact.form.namePlaceholder}
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'name-error' : undefined}
                  />
                  <FieldError id="name-error">{errors.name}</FieldError>
                </Field>

                <Field
                  data-disabled={isSubmitting}
                  data-invalid={!!errors.email}
                >
                  <ContactFieldLabel htmlFor="email">
                    {nl.contact.form.emailLabel}
                    <ContactRequiredMark />
                  </ContactFieldLabel>
                  <ContactInput
                    ref={emailRef}
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    disabled={isSubmitting}
                    required
                    value={formData.email}
                    onChange={handleChange}
                    placeholder={nl.contact.form.emailPlaceholder}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                  />
                  <FieldError id="email-error">{errors.email}</FieldError>
                </Field>
              </GoldgettersGrid>

              <ContactCategoryFieldset aria-describedby="category-hint">
                <ContactCategoryLegend>
                  {nl.contact.form.categoryLegend}
                </ContactCategoryLegend>
                <ContactCategoryList>
                  {CONTACT_CATEGORIES.map((category) => (
                    <ContactCategoryOption
                      key={category}
                      id={`category-${category}`}
                      name="category"
                      value={category}
                      checked={formData.category === category}
                      disabled={isSubmitting}
                      label={nl.contact.form.categories[category].label}
                      onChange={() => handleCategoryChange(category)}
                    />
                  ))}
                </ContactCategoryList>
                <ContactCategoryHint id="category-hint">
                  {getCategoryHelperText(formData.category)}
                </ContactCategoryHint>
              </ContactCategoryFieldset>

              <Field
                data-disabled={isSubmitting}
                data-invalid={!!errors.subject}
              >
                <ContactFieldLabel htmlFor="subject">
                  {nl.contact.form.subjectLabel}
                  <ContactRequiredMark />
                </ContactFieldLabel>
                <ContactInput
                  ref={subjectRef}
                  id="subject"
                  name="subject"
                  type="text"
                  disabled={isSubmitting}
                  required
                  value={formData.subject}
                  onChange={handleChange}
                  placeholder={nl.contact.form.subjectPlaceholder}
                  aria-invalid={!!errors.subject}
                  aria-describedby={
                    errors.subject ? 'subject-error' : undefined
                  }
                />
                <FieldError id="subject-error">{errors.subject}</FieldError>
              </Field>

              <Field
                data-disabled={isSubmitting}
                data-invalid={!!errors.message}
              >
                <ContactFieldLabel htmlFor="message">
                  {nl.contact.form.messageLabel}
                  <ContactRequiredMark />
                </ContactFieldLabel>
                <ContactTextarea
                  ref={messageRef}
                  id="message"
                  name="message"
                  disabled={isSubmitting}
                  required
                  value={formData.message}
                  onChange={handleChange}
                  placeholder={nl.contact.form.messagePlaceholder}
                  rows={7}
                  aria-invalid={!!errors.message}
                  aria-describedby={
                    errors.message ? 'message-error' : undefined
                  }
                />
                <FieldError id="message-error">{errors.message}</FieldError>
              </Field>
            </FieldGroup>

            {shouldRenderTurnstile && siteKey ? (
              <Field data-invalid={!!errors.turnstile}>
                <ContactVerificationHeading
                  ref={verificationHeadingRef}
                  aria-describedby={
                    [
                      verificationStatusText ? 'turnstile-status' : '',
                      errors.turnstile ? 'turnstile-error' : '',
                    ]
                      .filter(Boolean)
                      .join(' ') || undefined
                  }
                >
                  {nl.contact.form.verificationLabel}
                </ContactVerificationHeading>
                <ContactVerificationBox>
                  {verificationStatusText ? (
                    <BodyText
                      id="turnstile-status"
                      size="detail"
                      tone="muted"
                      role="status"
                      aria-live="polite"
                    >
                      {verificationStatusText}
                    </BodyText>
                  ) : null}
                  <Turnstile
                    ref={turnstileRef}
                    siteKey={siteKey}
                    onReady={handleTurnstileReady}
                    onLoadError={handleTurnstileLoadError}
                    onVerify={handleTurnstileVerify}
                    onError={handleTurnstileError}
                    onExpire={handleTurnstileExpire}
                  />
                </ContactVerificationBox>
                <FieldError id="turnstile-error">{errors.turnstile}</FieldError>
              </Field>
            ) : null}

            <ContactLiveRegion>
              {isSubmitting ? nl.contact.form.submitting : ''}
            </ContactLiveRegion>

            {submitStatus === 'success' ? (
              <ContactStatusAlert status="success">
                {nl.contact.form.success}
              </ContactStatusAlert>
            ) : null}

            {submitStatus === 'error' ? (
              <ContactStatusAlert status="error">
                {nl.contact.form.failure}
              </ContactStatusAlert>
            ) : null}

            <Separator />

            <ContactActionsRow>
              <BodyText size="detail" tone="muted">
                {nl.contact.form.privacy}
              </BodyText>
              <ContactSubmitButton
                type="submit"
                aria-disabled={isSubmitting}
                size="lg"
              >
                {isSubmitting ? (
                  <>
                    <Spinner data-icon="inline-start" aria-hidden="true" />
                    {nl.contact.form.submitting}
                  </>
                ) : (
                  <>
                    {nl.contact.form.submit}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </>
                )}
              </ContactSubmitButton>
            </ContactActionsRow>
          </GoldgettersStack>
        </form>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}
