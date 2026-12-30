import type { Media } from '@/payload-types';

const PREFERRED_IMAGE_SIZES = ['w960', 'w480', 'w1600'] as const;

/** Normalize a populated Payload image relation into a public media URL. */
export function normalizePublicImage(
  value: number | string | Media | null | undefined,
  title: string,
) {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  if (
    typeof value.mimeType !== 'string' ||
    !value.mimeType.toLowerCase().startsWith('image/') ||
    value.sizes === undefined
  ) {
    return null;
  }

  const filename = PREFERRED_IMAGE_SIZES.map(
    (size) => value.sizes?.[size]?.filename,
  ).find(
    (candidate): candidate is string =>
      typeof candidate === 'string' && candidate.length > 0,
  );
  if (filename === undefined) {
    return null;
  }

  const alt = typeof value.alt === 'string' ? value.alt.trim() : '';
  const focalX = normalizeFocalCoordinate(value.focalX);
  const focalY = normalizeFocalCoordinate(value.focalY);
  return {
    src: `/api/media/file/${encodeURIComponent(filename)}`,
    alt: alt || title,
    ...(focalX === null ? {} : { focalX }),
    ...(focalY === null ? {} : { focalY }),
  };
}

function normalizeFocalCoordinate(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : null;
}
