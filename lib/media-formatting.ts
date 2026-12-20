const PREFERRED_IMAGE_SIZES = ['w960', 'w480', 'w1600'] as const;

/** Normalize a populated Payload image relation into a public media URL. */
export function normalizePublicImage(value: unknown, title: string) {
  if (!isRecord(value)) {
    return null;
  }

  const sizes = value.sizes;
  if (
    typeof value.mimeType !== 'string' ||
    !value.mimeType.toLowerCase().startsWith('image/') ||
    !isRecord(sizes)
  ) {
    return null;
  }

  const variant = PREFERRED_IMAGE_SIZES.map((size) => sizes[size]).find(
    (candidate): candidate is Record<string, unknown> =>
      isRecord(candidate) &&
      typeof candidate.filename === 'string' &&
      candidate.filename.length > 0,
  );
  const filename = variant?.filename;
  if (typeof filename !== 'string') {
    return null;
  }

  const alt = typeof value.alt === 'string' ? value.alt.trim() : '';
  return {
    src: `/api/media/file/${encodeURIComponent(filename)}`,
    alt: alt || title,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
