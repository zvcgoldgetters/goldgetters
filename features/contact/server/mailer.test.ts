import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendContactEmail } from './mailer';

const SMTP_DEFAULT_PORT = 587;
const SMTP_TLS_PORT = 465;

const { createTransportMock, getSmtpPortMock, isSmtpConfiguredMock } =
  vi.hoisted(() => ({
    createTransportMock: vi.fn(),
    getSmtpPortMock: vi.fn(() => 587),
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

const sampleData = {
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

  it('returns false when transporter verification fails', async () => {
    isSmtpConfiguredMock.mockReturnValue(true);
    const sendMail = vi.fn();
    createTransportMock.mockReturnValue({
      sendMail,
      verify: vi.fn().mockRejectedValue(new Error('auth failed')),
    });

    await expect(sendContactEmail(sampleData)).resolves.toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('uses TLS on port 465, falls back to smtpUser, and escapes HTML content', async () => {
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
        subject: 'Contactformulier: Vraag & info',
        to: 'club@example.test',
      }),
    );
    const sentMail = sendMail.mock.calls[0]?.[0] as { html: string };
    expect(sentMail.html).toContain(
      'Hallo &lt;script&gt;alert(1)&lt;/script&gt;<br>Tot ziens &amp; &quot;groet&quot;',
    );
  });
});
