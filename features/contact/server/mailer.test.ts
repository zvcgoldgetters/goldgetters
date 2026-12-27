import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContactFormData } from '@/features/contact/schema';
import { sendContactEmail } from './mailer';

const SMTP_DEFAULT_PORT = 587;
const SMTP_TLS_PORT = 465;

const { createTransportMock, getSmtpPortMock, isSmtpConfiguredMock } =
  vi.hoisted(() => ({
    createTransportMock: vi.fn(),
    getSmtpPortMock: vi.fn(() => SMTP_DEFAULT_PORT),
    isSmtpConfiguredMock: vi.fn(),
  }));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: createTransportMock,
  },
}));

vi.mock('@/lib/env/server', () => ({
  isSmtpConfigured: isSmtpConfiguredMock,
  serverEnv: {
    contactEmailFrom: '',
    contactEmailTo: '',
    smtpHost: 'smtp.example.test',
    smtpPass: 'pass',
    get smtpPort() {
      return getSmtpPortMock();
    },
    smtpUser: 'club@example.test',
  },
}));

const sampleData: ContactFormData = {
  category: 'algemeen',
  email: 'sender@example.test',
  message: 'Hallo <script>alert(1)</script>\nTot ziens & "groet"',
  name: "Jan <O'Connor>",
  subject: 'Vraag & info',
};

describe('sendContactEmail', () => {
  afterEach(() => {
    getSmtpPortMock.mockReturnValue(SMTP_DEFAULT_PORT);
    vi.clearAllMocks();
  });

  it('returns false when SMTP is not configured', async () => {
    isSmtpConfiguredMock.mockReturnValue(false);

    await expect(sendContactEmail(sampleData)).resolves.toBe(false);
    expect(createTransportMock).not.toHaveBeenCalled();
  });

  it('returns false and logs sanitized metadata when transporter verification fails', async () => {
    isSmtpConfiguredMock.mockReturnValue(true);
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const sendMail = vi.fn();
    createTransportMock.mockReturnValue({
      sendMail,
      verify: vi.fn().mockRejectedValue(
        Object.assign(
          new Error('auth failed for club@example.test with pass'),
          {
            code: 'EAUTH',
            responseCode: 535,
          },
        ),
      ),
    });

    await expect(sendContactEmail(sampleData)).resolves.toBe(false);
    expect(createTransportMock).toHaveBeenCalledWith({
      auth: { pass: 'pass', user: 'club@example.test' },
      host: 'smtp.example.test',
      port: SMTP_DEFAULT_PORT,
      requireTLS: true,
      secure: false,
    });
    expect(sendMail).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Contact email transport verification failed.',
      { errorCode: 'EAUTH', responseCode: 535 },
    );
    const serialized = JSON.stringify(consoleErrorSpy.mock.calls);
    expect(serialized).not.toContain('club@example.test');
    expect(serialized).not.toContain('pass');
    expect(serialized).not.toContain('sender@example.test');
    consoleErrorSpy.mockRestore();
  });

  it('returns false and logs sanitized metadata when sendMail fails', async () => {
    isSmtpConfiguredMock.mockReturnValue(true);
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const sendMail = vi.fn().mockRejectedValue(
      Object.assign(
        new Error('550 rejected recipient sender@example.test / secret-token'),
        {
          code: 'EENVELOPE',
          response: '550 5.1.1 sender@example.test rejected',
          responseCode: 550,
          rejected: ['club@example.test'],
        },
      ),
    );
    createTransportMock.mockReturnValue({
      sendMail,
      verify: vi.fn().mockResolvedValue(true),
    });

    await expect(sendContactEmail(sampleData)).resolves.toBe(false);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Contact email delivery failed.',
      { errorCode: 'EENVELOPE', responseCode: 550 },
    );
    const serialized = JSON.stringify(consoleErrorSpy.mock.calls);
    expect(serialized).not.toContain('sender@example.test');
    expect(serialized).not.toContain('club@example.test');
    expect(serialized).not.toContain('secret-token');
    consoleErrorSpy.mockRestore();
  });

  it('uses TLS on port 465, falls back to smtpUser, includes category label, and escapes HTML content', async () => {
    isSmtpConfiguredMock.mockReturnValue(true);
    getSmtpPortMock.mockReturnValue(SMTP_TLS_PORT);
    const sendMail = vi.fn().mockResolvedValue({});
    createTransportMock.mockReturnValue({
      sendMail,
      verify: vi.fn().mockResolvedValue(true),
    });

    await expect(sendContactEmail(sampleData)).resolves.toBe(true);
    expect(createTransportMock).toHaveBeenCalledWith({
      auth: { pass: 'pass', user: 'club@example.test' },
      host: 'smtp.example.test',
      port: SMTP_TLS_PORT,
      secure: true,
    });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Jan &lt;O&#39;Connor&gt;" <club@example.test>',
        replyTo: 'sender@example.test',
        subject: 'Contactformulier (Algemeen): Vraag & info',
        to: 'club@example.test',
      }),
    );
    const sentMail = sendMail.mock.calls[0]?.[0] as {
      html: string;
      text: string;
    };
    expect(sentMail.text).toContain('Categorie: Algemeen');
    expect(sentMail.html).toContain('<strong>Categorie:</strong> Algemeen');
    expect(sentMail.html).toContain(
      'Hallo &lt;script&gt;alert(1)&lt;/script&gt;<br>Tot ziens &amp; &quot;groet&quot;',
    );
  });

  it.each([
    ['wedstrijdaanvraag', 'Wedstrijdaanvraag'],
    ['website', 'Website'],
  ] as const)(
    'includes %s category label without changing recipients',
    async (category, expectedLabel) => {
      isSmtpConfiguredMock.mockReturnValue(true);
      const sendMail = vi.fn().mockResolvedValue({});
      createTransportMock.mockReturnValue({
        sendMail,
        verify: vi.fn().mockResolvedValue(true),
      });

      await expect(sendContactEmail({ ...sampleData, category })).resolves.toBe(
        true,
      );
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: `Contactformulier (${expectedLabel}): Vraag & info`,
          to: 'club@example.test',
        }),
      );
      const sentMail = sendMail.mock.calls[0]?.[0] as {
        html: string;
        text: string;
      };
      expect(sentMail.text).toContain(`Categorie: ${expectedLabel}`);
      expect(sentMail.html).toContain(
        `<strong>Categorie:</strong> ${expectedLabel}`,
      );
    },
  );
});
