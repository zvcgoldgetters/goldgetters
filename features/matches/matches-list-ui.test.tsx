// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MatchesIntro } from './matches-list-ui';

function openAgendaMenu(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
}

describe('MatchesIntro agenda menu', () => {
  afterEach(() => {
    cleanup();
  });

  it('opens the agenda menu with Apple, Google and .ics links and closes on item click', () => {
    render(
      <MatchesIntro
        siteOrigin="https://goldgetters.be/"
        seasonId="season 2025/2026"
      />,
    );

    const trigger = screen.getByRole('button', { name: /Agenda/i });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    openAgendaMenu(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const apple = screen.getByRole('menuitem', { name: 'Apple Calendar' });
    const google = screen.getByRole('menuitem', { name: /Google Calendar/i });
    const download = screen.getByRole('menuitem', { name: 'Download .ics' });

    expect(apple.getAttribute('href')).toBe(
      'webcal://goldgetters.be/wedstrijden/kalender.ics?season=season+2025%2F2026',
    );
    expect(google.getAttribute('href')).toBe(
      `https://calendar.google.com/calendar/r?cid=${encodeURIComponent('webcal://goldgetters.be/wedstrijden/kalender.ics?season=season+2025%2F2026')}`,
    );
    expect(google.getAttribute('target')).toBe('_blank');
    expect(google.getAttribute('rel')).toBe('noopener noreferrer');
    expect(download.getAttribute('href')).toBe(
      '/wedstrijden/kalender.ics?season=season+2025%2F2026',
    );

    fireEvent.click(apple);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on Escape and returns focus to the trigger button', async () => {
    render(<MatchesIntro siteOrigin="https://goldgetters.be" />);

    const trigger = screen.getByRole('button', { name: /Agenda/i });
    openAgendaMenu(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });
  });

  it('closes when clicking outside the menu container', async () => {
    render(
      <div>
        <MatchesIntro siteOrigin="https://goldgetters.be" />
        <button type="button">Outside</button>
      </div>,
    );

    const trigger = screen.getByRole('button', { name: /Agenda/i });
    const outsideButton = screen.getByRole('button', { name: 'Outside' });
    openAgendaMenu(trigger);
    expect(screen.getByRole('menu')).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    fireEvent.pointerDown(outsideButton, {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse',
    });
    fireEvent.focusIn(outsideButton);
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBeNull();
    });
  });
});
