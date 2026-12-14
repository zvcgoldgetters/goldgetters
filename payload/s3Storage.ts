import { s3Storage } from '@payloadcms/storage-s3';

function validateEndpoint(endpoint: string): void {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined;
  if (!url || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('S3_ENDPOINT must be an HTTPS URL without credentials');
  }
}

/** Keep storage disabled until all settings are explicitly supplied, while keeping the schema consistent. */
export function createMediaStorage(
  env: Record<string, string | undefined> = process.env,
) {
  const enabled = env.S3_ENABLED?.trim().toLowerCase();
  if (!enabled || enabled === 'false') {
    return s3Storage({
      enabled: false,
      alwaysInsertFields: true,
      bucket: '',
      collections: { media: {} },
      config: {},
      signedDownloads: false,
    });
  }
  if (enabled !== 'true') {
    throw new Error('S3_ENABLED must be true or false');
  }

  const bucket = env.S3_BUCKET?.trim();
  const region = env.S3_REGION?.trim();
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
  if (!bucket || !region || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'S3 storage requires a bucket, region, access key, and secret key',
    );
  }
  const endpoint = env.S3_ENDPOINT?.trim();
  if (endpoint) {
    validateEndpoint(endpoint);
  }
  return s3Storage({
    enabled: true,
    alwaysInsertFields: true,
    bucket,
    collections: { media: {} },
    signedDownloads: false,
    config: {
      region,
      credentials: { accessKeyId, secretAccessKey },
      ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
    },
  });
}
