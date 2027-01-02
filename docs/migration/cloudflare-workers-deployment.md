# Selectable Cloudflare Workers deployment

## Decision

On 2027-01-02, the user chose one shared application codebase deployable to Vercel or Cloudflare Workers, with only one active deployment at a time. Cloudflare is an alternative deployment target; this work does not require a second live copy or a production cutover. Vercel remains available.

Payload, Turso/libSQL, S3-compatible media storage, access rules, and the image pipeline use the shared application configuration. Cloudflare-specific files are limited to OpenNext/Wrangler deployment configuration and a small request-time environment bridge. Cloudflare R2 media storage is accessed through its S3-compatible endpoint, using the same `S3_*` variables as any other S3-compatible service; there is no R2 bucket binding in Payload. OpenNext's incremental cache uses a separate `NEXT_INC_CACHE_R2_BUCKET` R2 binding in `wrangler.jsonc`.

## Shared environment names

Set these names in the selected deployment environment. Never commit their values:

- `PAYLOAD_SECRET`
- `DATABASE_URL` (or existing `DATABASE_URI`) and `DATABASE_AUTH_TOKEN` for remote libSQL/Turso
- `S3_ENABLED=true`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, and `S3_ENDPOINT` for S3-compatible media
- Existing mail, site-origin, Turnstile, and Payload settings as required by the routes in use

For Cloudflare, provide the database and S3 credentials as Worker secrets and the remaining strings as Worker variables through the account's normal settings. Do not copy secret values into `wrangler.jsonc`. For Vercel, use the same environment variable names in the selected Vercel environment. Keep the S3 bucket private; the application continues to control delivery through Payload's media access policy.

## Image processing

Payload's `sharp` dependency is replaced at runtime by one shared jSquash/WASM pipeline, including JPEG, PNG, WebP, and animated GIF decoding and WebP output for the configured 480/960/1600 sizes. EXIF orientation, no-upscale sizing, and animated GIF WebP generation have local integration coverage. Sharp remains a development dependency for migration scripts and test fixture generation; it is not imported by the application runtime config.

Uploads of image formats outside JPEG, PNG, WebP, and GIF are not accepted by the shared media collection. The S3-backed production path, focal-point edits against S3 objects, and runtime memory/CPU behavior still need a non-production Cloudflare preview check. Do not make private originals public to enable resizing.

## Cloudflare deployment files and commands

OpenNext requires `open-next.config.ts` and `wrangler.jsonc`; those files describe how the shared Next.js app is packaged for Workers. `wrangler.jsonc` contains local placeholder resource names only and is not deploy-ready. The user must provision and select real Cloudflare resources and environment values before using these commands.

Because `open-next.config.ts` enables OpenNext's R2 incremental cache (`r2IncrementalCache`), provision a **dedicated** R2 bucket for incremental cache entries (separate from the private Payload media bucket) and bind it in `wrangler.jsonc` under `r2_buckets` as `NEXT_INC_CACHE_R2_BUCKET`:

```jsonc
"r2_buckets": [
  {
    "binding": "NEXT_INC_CACHE_R2_BUCKET",
    "bucket_name": "<your-non-prod-or-prod-next-inc-cache-bucket>",
  },
],
```

Without `NEXT_INC_CACHE_R2_BUCKET`, OpenNext throws `IgnorableError('No R2 bucket')` on cache get/set/delete operations. Create separate buckets for non-production preview and production, and verify incremental cache and revalidation behavior in the preview deployment.

The Worker bundle build deliberately does not run database migrations. Prepare and migrate the intended non-production database as a separate step, then build with that same database URL so static generation can read its content:

```sh
npm run migrate
npm run cloudflare:build
```

For deployment, configure the selected target's database and S3 variables in its environment, and deploy the generated bundle with Wrangler. Do not point a build job at a production database. Production migration and cutover remain separately approved operational actions.

Use the same `npm run build` path for the Node/Vercel target. Select the active provider in its hosting configuration; do not keep both providers serving production traffic. The Worker build uses remote `DATABASE_URL` at request time and rejects local `file:` database URLs. The checked-in SQLite migrations remain unchanged.

## Verification state

The shared image/config tests and standard Node build checks are run in CI. A Cloudflare preview deployment and live Turso/S3 reads, writes, admin edits, authenticated media delivery, cache revalidation, and redirect smoke checks remain required before calling Workers support complete. No Cloudflare resources or production settings have been changed by this PR.
