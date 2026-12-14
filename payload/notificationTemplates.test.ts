import { describe, expect, it } from 'vitest';
import { renderRsvpNotification } from './notificationTemplates';

const event = {
  date: 'Donderdag 18:30',
  location: 'Sportpark <veld 2>',
  title: 'Training & wedstrijd',
};
const responseUrl = 'https://example.test/rsvp/fixture-token';

describe('renderRsvpNotification', () => {
  it('renders invitation and reminder links only for HTTPS URLs', () => {
    const invitation = renderRsvpNotification({
      event,
      kind: 'invitation',
      responseUrl,
    });
    const reminder = renderRsvpNotification({
      event,
      kind: 'reminder',
      responseUrl,
    });

    expect(invitation.subject).toBe('Uitnodiging: Training & wedstrijd');
    expect(invitation.text).toContain(responseUrl);
    expect(invitation.html).toContain(
      'href="https://example.test/rsvp/fixture-token"',
    );
    expect(reminder.subject).toBe('Herinnering: Training & wedstrijd');
    expect(reminder.html).toContain('Je hebt nog niet gereageerd');
    expect(() =>
      renderRsvpNotification({
        event,
        kind: 'invitation',
        responseUrl: 'javascript:alert(1)',
      }),
    ).toThrow('Response URL must be an absolute HTTPS URL.');
  });

  it('renders synthetic response, cancellation, and rescheduling messages', () => {
    const response = renderRsvpNotification({
      event,
      kind: 'response',
      response: 'maybe',
    });
    const cancellation = renderRsvpNotification({
      event,
      kind: 'cancellation',
    });
    const rescheduling = renderRsvpNotification({
      event: { ...event, date: 'Vrijdag 19:00' },
      kind: 'rescheduling',
      previousDate: 'Donderdag 18:30',
    });

    expect(response.text).toContain('Antwoord: Misschien');
    expect(cancellation.subject).toBe('Geannuleerd: Training & wedstrijd');
    expect(cancellation.text).toContain('Het evenement is geannuleerd.');
    expect(rescheduling.text).toContain('Oude datum: Donderdag 18:30');
    expect(rescheduling.text).toContain('Wanneer: Vrijdag 19:00');
  });

  it('escapes HTML values and keeps subjects on one line', () => {
    const rendered = renderRsvpNotification({
      event: {
        date: '2026-12-20\nBcc: other@example.test',
        location: '<img src=x onerror=alert(1)>',
        title: 'Meeting\r\nBcc: other@example.test',
      },
      kind: 'cancellation',
    });

    expect(rendered.subject).toBe(
      'Geannuleerd: Meeting Bcc: other@example.test',
    );
    expect(rendered.html).not.toContain('<img src=x');
    expect(rendered.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(rendered.subject).not.toContain('\n');
  });

  it('rejects missing required fields rather than producing a partial message', () => {
    expect(() =>
      renderRsvpNotification({
        event: { ...event, title: '  ' },
        kind: 'cancellation',
      }),
    ).toThrow('Event title is required.');
  });
});
