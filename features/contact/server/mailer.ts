import nodemailer from 'nodemailer';
import {
  CONTACT_CATEGORY_LABELS,
  DEFAULT_CONTACT_CATEGORY,
  isContactCategory,
} from '@/lib/contact/categories';
import { extractSafeSmtpError } from '@/lib/email/safe-error';
import {
  isSmtpConfigured,
  serverEnv,
  type resolveServerEnv,
} from '@/lib/env/server';
import type { ContactFormData } from '@/features/contact/schema';

const SMTP_TLS_PORT = 465;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendContactEmail(
  data: ContactFormData,
  runtimeEnv: ReturnType<typeof resolveServerEnv> = serverEnv,
): Promise<boolean> {
  if (!isSmtpConfigured(runtimeEnv)) {
    return false;
  }

  const isImplicitTls = runtimeEnv.smtpPort === SMTP_TLS_PORT;
  const transporter = nodemailer.createTransport({
    host: runtimeEnv.smtpHost,
    port: runtimeEnv.smtpPort,
    secure: isImplicitTls,
    ...(isImplicitTls ? {} : { requireTLS: true }),
    auth: {
      user: runtimeEnv.smtpUser,
      pass: runtimeEnv.smtpPass,
    },
  });

  try {
    await transporter.verify();
  } catch (err) {
    console.error(
      'Contact email transport verification failed.',
      extractSafeSmtpError(err),
    );
    return false;
  }

  const contactEmailTo = runtimeEnv.contactEmailTo || runtimeEnv.smtpUser;
  const contactEmailFrom = runtimeEnv.contactEmailFrom || runtimeEnv.smtpUser;
  const category = isContactCategory(data.category)
    ? data.category
    : DEFAULT_CONTACT_CATEGORY;
  const categoryLabel = CONTACT_CATEGORY_LABELS[category];
  const safeName = escapeHtml(data.name);
  const safeEmail = escapeHtml(data.email);
  const safeCategory = escapeHtml(categoryLabel);
  const safeSubject = escapeHtml(data.subject);
  const safeMessage = escapeHtml(data.message).replaceAll('\n', '<br>');

  try {
    await transporter.sendMail({
      from: `"${safeName}" <${contactEmailFrom}>`,
      to: contactEmailTo,
      replyTo: data.email,
      subject: `Contactformulier (${categoryLabel}): ${data.subject}`,
      text: `Naam: ${data.name}\nE-mail: ${data.email}\nCategorie: ${categoryLabel}\nOnderwerp: ${data.subject}\n\nBericht:\n${data.message}`,
      html: `<!DOCTYPE html><html><body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;"><div style="max-width: 600px; margin: 0 auto; padding: 20px;"><h2>Nieuw contactformulier bericht</h2><p><strong>Naam:</strong> ${safeName}</p><p><strong>E-mail:</strong> <a href="mailto:${safeEmail}">${safeEmail}</a></p><p><strong>Categorie:</strong> ${safeCategory}</p><p><strong>Onderwerp:</strong> ${safeSubject}</p><p><strong>Bericht:</strong><br>${safeMessage}</p></div></body></html>`,
    });
  } catch (err) {
    console.error('Contact email delivery failed.', extractSafeSmtpError(err));
    return false;
  }

  return true;
}
