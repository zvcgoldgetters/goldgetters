// Pure rendering only. This module does not send email or activate an RSVP workflow.
export type NotificationEvent = {
  title: string;
  date: string;
  location?: string;
};

export type RsvpNotification =
  | {
      kind: 'invitation';
      event: NotificationEvent;
      responseUrl: string;
    }
  | {
      kind: 'response';
      event: NotificationEvent;
      response: 'yes' | 'no' | 'maybe' | 'none';
    }
  | {
      kind: 'cancellation';
      event: NotificationEvent;
    }
  | {
      kind: 'rescheduling';
      event: NotificationEvent;
      previousDate: string;
    }
  | {
      kind: 'reminder';
      event: NotificationEvent;
      responseUrl: string;
    };

export type RenderedNotification = {
  subject: string;
  text: string;
  html: string;
};

const responseLabels = {
  yes: 'Ja',
  no: 'Nee',
  maybe: 'Misschien',
  none: 'Geen antwoord',
} as const;

function singleLine(value: string, field: string): string {
  const clean = value.replace(/\s+/g, ' ').trim();

  if (!clean) {
    throw new Error(`${field} is required.`);
  }

  return clean;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function requireHttpsUrl(value: string): string {
  if (!URL.canParse(value)) {
    throw new Error('Response URL must be an absolute HTTPS URL.');
  }

  const url = new URL(value);

  if (
    url.protocol !== 'https:' ||
    !url.hostname ||
    url.username ||
    url.password
  ) {
    throw new Error('Response URL must be an absolute HTTPS URL.');
  }

  return url.toString();
}

function normalizedEvent(event: NotificationEvent): NotificationEvent {
  return {
    title: singleLine(event.title, 'Event title'),
    date: singleLine(event.date, 'Event date'),
    ...(event.location
      ? { location: singleLine(event.location, 'Event location') }
      : {}),
  };
}

function eventText(event: NotificationEvent): string {
  return [
    `Evenement: ${event.title}`,
    `Wanneer: ${event.date}`,
    ...(event.location ? [`Locatie: ${event.location}`] : []),
  ].join('\n');
}

function eventHtml(event: NotificationEvent): string {
  return [
    `<p><strong>Evenement:</strong> ${escapeHtml(event.title)}</p>`,
    `<p><strong>Wanneer:</strong> ${escapeHtml(event.date)}</p>`,
    ...(event.location
      ? [`<p><strong>Locatie:</strong> ${escapeHtml(event.location)}</p>`]
      : []),
  ].join('');
}

function render(
  subject: string,
  lines: string[],
  body: string,
): RenderedNotification {
  return {
    subject,
    text: lines.join('\n'),
    html: `<!doctype html><html lang="nl"><body>${body}</body></html>`,
  };
}

export function renderRsvpNotification(
  notification: RsvpNotification,
): RenderedNotification {
  const event = normalizedEvent(notification.event);
  const subjectTitle = event.title;
  const detailsText = eventText(event);
  const detailsHtml = eventHtml(event);

  switch (notification.kind) {
    case 'invitation': {
      const responseUrl = requireHttpsUrl(notification.responseUrl);
      return render(
        `Uitnodiging: ${subjectTitle}`,
        [
          'Je bent uitgenodigd voor een evenement.',
          detailsText,
          `Bekijk en beantwoord de uitnodiging: ${responseUrl}`,
        ],
        `<p>Je bent uitgenodigd voor een evenement.</p>${detailsHtml}<p><a href="${escapeHtml(responseUrl)}">Bekijk en beantwoord de uitnodiging</a></p>`,
      );
    }
    case 'response': {
      const response = responseLabels[notification.response];
      return render(
        `Antwoord ontvangen: ${subjectTitle}`,
        [
          'We hebben je antwoord ontvangen.',
          detailsText,
          `Antwoord: ${response}`,
        ],
        `<p>We hebben je antwoord ontvangen.</p>${detailsHtml}<p><strong>Antwoord:</strong> ${escapeHtml(response)}</p>`,
      );
    }
    case 'cancellation':
      return render(
        `Geannuleerd: ${subjectTitle}`,
        ['Het evenement is geannuleerd.', detailsText],
        `<p>Het evenement is geannuleerd.</p>${detailsHtml}`,
      );
    case 'rescheduling': {
      const previousDate = singleLine(
        notification.previousDate,
        'Previous event date',
      );
      return render(
        `Wijziging: ${subjectTitle}`,
        [
          'Het evenement is verplaatst.',
          `Oude datum: ${previousDate}`,
          detailsText,
        ],
        `<p>Het evenement is verplaatst.</p><p><strong>Oude datum:</strong> ${escapeHtml(previousDate)}</p>${detailsHtml}`,
      );
    }
    case 'reminder': {
      const responseUrl = requireHttpsUrl(notification.responseUrl);
      return render(
        `Herinnering: ${subjectTitle}`,
        [
          'Je hebt nog niet gereageerd op deze uitnodiging.',
          detailsText,
          `Bekijk en beantwoord de uitnodiging: ${responseUrl}`,
        ],
        `<p>Je hebt nog niet gereageerd op deze uitnodiging.</p>${detailsHtml}<p><a href="${escapeHtml(responseUrl)}">Bekijk en beantwoord de uitnodiging</a></p>`,
      );
    }
  }
}
