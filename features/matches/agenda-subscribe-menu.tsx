'use client';

import { CalendarPlus, Download } from 'lucide-react';
import {
  ActionMenuChevron,
  ActionMenuItem,
  ActionMenuPanel,
  ActionMenuRoot,
  ActionMenuSrOnly,
  ActionMenuTrigger,
} from '@/components/goldgetters/design/action-menu';
import {
  AppleIcon,
  GoogleIcon,
} from '@/components/goldgetters/design/brand-icons';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import { buildCalendarSubscribeUrls } from './matches-list-utils';

export function AgendaSubscribeMenu({
  siteOrigin,
  seasonId,
}: {
  siteOrigin: string;
  seasonId?: string | null;
}) {
  const { webcalUrl, googleCalendarUrl, downloadUrl } =
    buildCalendarSubscribeUrls(siteOrigin, seasonId);

  return (
    <ActionMenuRoot>
      <ActionMenuTrigger>
        <GoldgettersButton type="button" tone="control">
          <CalendarPlus size={15} aria-hidden="true" />
          <span>Agenda</span>
          <ActionMenuChevron />
        </GoldgettersButton>
      </ActionMenuTrigger>
      <ActionMenuPanel aria-label="Toevoegen aan agenda">
        <ActionMenuItem>
          <a href={webcalUrl}>
            <AppleIcon />
            Apple Calendar
          </a>
        </ActionMenuItem>
        <ActionMenuItem>
          <a href={googleCalendarUrl} target="_blank" rel="noopener noreferrer">
            <GoogleIcon />
            <span>
              Google Calendar
              <ActionMenuSrOnly> (opent in nieuw tabblad)</ActionMenuSrOnly>
            </span>
          </a>
        </ActionMenuItem>
        <ActionMenuItem>
          <a href={downloadUrl}>
            <Download size={16} aria-hidden="true" />
            Download .ics
          </a>
        </ActionMenuItem>
      </ActionMenuPanel>
    </ActionMenuRoot>
  );
}
