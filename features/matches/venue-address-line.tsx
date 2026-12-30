import { MapPin } from 'lucide-react';
import {
  BodyText,
  InlineActionLink,
} from '@/components/goldgetters/design/typography';

export function VenueAddressLine({
  address,
  mapHref,
}: {
  address: string | null;
  mapHref: string | null;
}) {
  if (address && mapHref) {
    return (
      <InlineActionLink
        href={mapHref}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MapPin size={14} aria-hidden="true" />
        {address}
      </InlineActionLink>
    );
  }
  if (address) {
    return (
      <BodyText size="detail" tone="muted">
        {address}
      </BodyText>
    );
  }
  if (mapHref) {
    return (
      <InlineActionLink
        href={mapHref}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MapPin size={14} aria-hidden="true" />
        Bekijk op kaart
      </InlineActionLink>
    );
  }
  return null;
}
