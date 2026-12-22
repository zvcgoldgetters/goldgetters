/* eslint-disable @typescript-eslint/naming-convention, functional/no-loop-statements, functional/immutable-data, functional/no-let, complexity, id-length -- Sequential CLI migration runner consuming snake_case Python manifest JSON. */
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { getPayload, type Payload } from 'payload';
import { linkPlayerPhoto } from './payload-adapter';

interface PlannedSource {
  fid: number;
  archive_path: string;
  references: unknown[];
}

interface PlannedObject {
  source_scheme: string;
  mime: string;
  sha256: string;
  sources: PlannedSource[];
}

interface MediaPlan {
  schema_version: number;
  archive_sha256: string;
  objects: PlannedObject[];
  issues: unknown[];
  dangling_file_references: unknown[];
}

interface ExtractedReference {
  field: string;
  source_type: string;
  source_id: string;
  target_collection: string;
}

interface ExtractedRecord {
  source_type: string;
  source_id: string;
  updated_at?: string;
  data: Record<string, unknown>;
  references?: ExtractedReference[];
}

type PlayerProjection = {
  uid: number;
  player_status: string;
  legacy_picture_fid?: number;
};

interface CliOptions {
  planPath: string;
  archivePath: string;
  newsPath?: string;
  albumsPath?: string;
  playersPath?: string;
  teamsPath?: string;
  venuesPath?: string;
  environment: string;
  apply: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  let planPath = '';
  let archivePath = '';
  let newsPath: string | undefined;
  let albumsPath: string | undefined;
  let playersPath: string | undefined;
  let teamsPath: string | undefined;
  let venuesPath: string | undefined;
  let environment = 'staging';
  let apply = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--plan') {
      planPath = argv[++i] ?? '';
    } else if (arg === '--archive') {
      archivePath = argv[++i] ?? '';
    } else if (arg === '--news') {
      newsPath = argv[++i] ?? '';
    } else if (arg === '--albums') {
      albumsPath = argv[++i] ?? '';
    } else if (arg === '--players') {
      playersPath = argv[++i] ?? '';
    } else if (arg === '--teams') {
      teamsPath = argv[++i] ?? '';
    } else if (arg === '--venues') {
      venuesPath = argv[++i] ?? '';
    } else if (arg === '--env') {
      environment = argv[++i] ?? '';
    } else if (arg === 'apply') {
      apply = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!planPath || !archivePath) {
    throw new Error('Provide --plan <path> and --archive <path>');
  }
  return {
    planPath,
    archivePath,
    newsPath,
    albumsPath,
    playersPath,
    teamsPath,
    venuesPath,
    environment,
    apply,
  };
}

function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function hasRelationshipValue(value: unknown): boolean {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0;
  }
  if (typeof value === 'string') {
    return value.length > 0;
  }
  if (typeof value !== 'object' || value === null || !('id' in value)) {
    return false;
  }
  const id = (value as { id?: unknown }).id;
  return (
    (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) ||
    (typeof id === 'string' && id.length > 0)
  );
}

function uniqueFilenameForObject(
  obj: PlannedObject,
  basenameCounts: Map<string, number>,
): string {
  const canonicalFid = Math.min(...obj.sources.map((s) => s.fid));
  const rawName = path.posix.basename(obj.sources[0].archive_path);
  if ((basenameCounts.get(rawName) ?? 0) <= 1) {
    return rawName;
  }
  const ext = path.posix.extname(rawName);
  const stem = rawName.slice(0, rawName.length - ext.length);
  return `${stem}-${canonicalFid}${ext}`;
}

function isPlayerPictureObject(obj: PlannedObject): boolean {
  return obj.sources.some((source) =>
    source.references.some(
      (reference) =>
        typeof reference === 'object' &&
        reference !== null &&
        (reference as Record<string, unknown>).table === 'users' &&
        (reference as Record<string, unknown>).column === 'picture',
    ),
  );
}

async function findSourceMapping(
  payload: Payload,
  sourceType: string,
  sourceId: string,
): Promise<{
  id: number | string;
  targetCollection: string;
  targetId: string;
  sourceUpdatedAt?: string | null;
} | null> {
  const res = await payload.find({
    collection: 'source-records',
    where: {
      and: [
        { sourceType: { equals: sourceType } },
        { sourceId: { equals: sourceId } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const doc = res.docs[0] as
    | {
        id: number | string;
        targetCollection: string;
        targetId: string;
        sourceUpdatedAt?: string | null;
      }
    | undefined;
  return doc ?? null;
}

async function createSourceMapping(
  payload: Payload,
  data: {
    sourceType: string;
    sourceId: string;
    targetCollection: string;
    targetId: string;
    sourceUpdatedAt?: string;
    importRun: string;
  },
): Promise<void> {
  await payload.create({
    collection: 'source-records',
    data,
    overrideAccess: true,
  });
}

async function updateSourceMapping(
  payload: Payload,
  id: number | string,
  data: { sourceUpdatedAt?: string; importRun: string },
): Promise<void> {
  await payload.update({
    collection: 'source-records',
    id,
    data,
    overrideAccess: true,
  });
}

function extractPlannedFiles(
  archivePath: string,
  plan: MediaPlan,
): { tmpDir: string; fileBySha: Map<string, Buffer> } {
  const archiveBytes = readFileSync(archivePath);
  const actualSha = sha256Hex(archiveBytes);
  if (actualSha !== plan.archive_sha256) {
    throw new Error(
      `Archive SHA-256 mismatch: expected ${plan.archive_sha256}, got ${actualSha}`,
    );
  }

  const tmpDir = mkdtempSync(path.join(tmpdir(), 'gg-media-import-'));
  const memberPaths = plan.objects.map((o) => o.sources[0].archive_path);
  execFileSync(
    'tar',
    ['-xzf', archivePath, '-C', tmpDir, '--files-from', '-'],
    {
      input: `${memberPaths.join('\n')}\n`,
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );

  const fileBySha = new Map<string, Buffer>();
  for (const obj of plan.objects) {
    const relPath = obj.sources[0].archive_path;
    const diskPath = path.resolve(tmpDir, relPath);
    if (!diskPath.startsWith(`${tmpDir}${path.sep}`)) {
      throw new Error(`Unsafe archive path: ${relPath}`);
    }
    const bytes = readFileSync(diskPath);
    if (sha256Hex(bytes) !== obj.sha256) {
      throw new Error(`File SHA-256 mismatch for ${relPath}`);
    }
    fileBySha.set(obj.sha256, bytes);
  }
  return { tmpDir, fileBySha };
}

async function run(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.environment === 'production' && opts.apply) {
    throw new Error(
      'Production apply requires a separately approved cutover procedure',
    );
  }
  if (
    process.env.PAYLOAD_DROP_DATABASE === 'true' ||
    process.env.NODE_ENV === 'production'
  ) {
    throw new Error('Database drop and production mode are not permitted');
  }
  if (process.env.PAYLOAD_MIGRATING !== 'true') {
    throw new Error('PAYLOAD_MIGRATING=true is required');
  }
  if (process.env.PAYLOAD_IMPORT_TRANSACTIONS !== 'true') {
    throw new Error('PAYLOAD_IMPORT_TRANSACTIONS=true is required');
  }

  const plan = JSON.parse(readFileSync(opts.planPath, 'utf8')) as MediaPlan;
  if (plan.issues.length > 0 || plan.dangling_file_references.length > 0) {
    throw new Error('Media plan has unresolved issues or dangling references');
  }
  const players: PlayerProjection[] = opts.playersPath
    ? (JSON.parse(readFileSync(opts.playersPath, 'utf8')) as PlayerProjection[])
    : [];
  if (
    !Array.isArray(players) ||
    players.some(
      (player) =>
        !player ||
        !Number.isSafeInteger(player.uid) ||
        player.uid <= 0 ||
        !['active', 'reserve', 'historical', 'inactive'].includes(
          player.player_status,
        ) ||
        (player.legacy_picture_fid !== undefined &&
          player.legacy_picture_fid !== null &&
          (!Number.isSafeInteger(player.legacy_picture_fid) ||
            player.legacy_picture_fid <= 0)),
    ) ||
    new Set(players.map((player) => player.uid)).size !== players.length
  ) {
    throw new Error('Invalid player projection');
  }

  const basenameCounts = new Map<string, number>();
  for (const obj of plan.objects) {
    const base = path.posix.basename(obj.sources[0].archive_path);
    basenameCounts.set(base, (basenameCounts.get(base) ?? 0) + 1);
  }

  const { tmpDir, fileBySha } = extractPlannedFiles(opts.archivePath, plan);
  const runId = `media-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
  const startedAt = new Date().toISOString();

  const { default: config } = await import('../../payload.config');
  const payload = await getPayload({ config });

  const mediaSummary = {
    plannedObjects: plan.objects.length,
    plannedSources: plan.objects.reduce((sum, o) => sum + o.sources.length, 0),
    createdMedia: 0,
    reusedMedia: 0,
    createdFileMappings: 0,
    existingFileMappings: 0,
    errors: [] as { sha256: string; error: string }[],
  };

  // Maps file fid -> media target ID (including simulated IDs in dry-run)
  const dryRunFileIdMap = new Map<string, number>();
  let simulatedMediaId = 1_000_000;

  try {
    if (opts.apply) {
      await payload.create({
        collection: 'import-runs',
        data: {
          runId,
          manifestId: `sha256:${plan.archive_sha256}`,
          environment: opts.environment,
          dryRun: false,
          status: 'running',
          startedAt,
        },
        overrideAccess: true,
      });
    }

    // Phase 1: Deduplicated media objects + source-records for all fids
    for (const obj of plan.objects) {
      const fids = obj.sources.map((s) => s.fid).sort((a, b) => a - b);
      const canonicalFid = fids[0];
      const existingMappings = new Map<number, string>();

      for (const fid of fids) {
        const mapping = await findSourceMapping(payload, 'file', String(fid));
        if (mapping) {
          if (mapping.targetCollection !== 'media') {
            throw new Error(
              `file:${fid} mapped to ${mapping.targetCollection}`,
            );
          }
          existingMappings.set(fid, mapping.targetId);
        }
      }

      const uniqueTargets = new Set(existingMappings.values());
      if (uniqueTargets.size > 1) {
        throw new Error(
          `Conflicting existing media targets for sha256 ${obj.sha256}`,
        );
      }

      let mediaTargetId: string;
      if (uniqueTargets.size === 1) {
        mediaTargetId = [...uniqueTargets][0];
        mediaSummary.reusedMedia += 1;
      } else {
        const buffer = fileBySha.get(obj.sha256);
        if (!buffer) {
          throw new Error(`Missing extracted bytes for ${obj.sha256}`);
        }
        const filename = uniqueFilenameForObject(obj, basenameCounts);

        if (!opts.apply) {
          if (obj.mime.startsWith('image/')) {
            await sharp(buffer, { failOn: 'warning' }).stats();
          }
          simulatedMediaId += 1;
          mediaTargetId = String(simulatedMediaId);
          mediaSummary.createdMedia += 1;
        } else {
          const doc = await payload.create({
            collection: 'media',
            data: {
              legacyFileId: canonicalFid,
              alt: isPlayerPictureObject(obj) ? '' : filename,
            },
            file: {
              data: buffer,
              mimetype: obj.mime,
              name: filename,
              size: buffer.length,
            },
            overrideAccess: true,
          });
          mediaTargetId = String(doc.id);
          mediaSummary.createdMedia += 1;
        }
      }

      for (const fid of fids) {
        dryRunFileIdMap.set(String(fid), Number(mediaTargetId));
        if (existingMappings.has(fid)) {
          mediaSummary.existingFileMappings += 1;
        } else {
          if (opts.apply) {
            await createSourceMapping(payload, {
              sourceType: 'file',
              sourceId: String(fid),
              targetCollection: 'media',
              targetId: mediaTargetId,
              importRun: runId,
            });
          }
          mediaSummary.createdFileMappings += 1;
        }
      }
    }

    // Phase 2: Attach imported media to mapped content records.
    const contentSummaries: Record<
      string,
      {
        total: number;
        created: number;
        updated: number;
        unchanged: number;
        skipped: number;
        unresolved: { sourceId: string; field: string; target: string }[];
      }
    > = {};

    const importCollection = async (
      collection: 'news' | 'albums' | 'teams' | 'venues',
      records: ExtractedRecord[],
    ) => {
      const summary = {
        total: records.length,
        created: 0,
        updated: 0,
        unchanged: 0,
        skipped: 0,
        unresolved: [] as {
          sourceId: string;
          field: string;
          target: string;
        }[],
      };

      for (const rec of records) {
        let data: Record<string, unknown> = { ...rec.data };
        const manyRefs: Record<string, number[]> = {};
        let hasUnresolved = false;

        for (const ref of rec.references ?? []) {
          let targetNum: number | undefined;
          if (
            ref.source_type === 'file' &&
            ref.target_collection === 'media' &&
            dryRunFileIdMap.has(ref.source_id)
          ) {
            targetNum = dryRunFileIdMap.get(ref.source_id);
          } else {
            const refMap = await findSourceMapping(
              payload,
              ref.source_type,
              ref.source_id,
            );
            if (refMap && refMap.targetCollection === ref.target_collection) {
              targetNum = Number(refMap.targetId);
            }
          }

          if (
            !targetNum ||
            !Number.isSafeInteger(targetNum) ||
            targetNum <= 0
          ) {
            hasUnresolved = true;
            summary.unresolved.push({
              sourceId: rec.source_id,
              field: ref.field,
              target: `${ref.source_type}:${ref.source_id}`,
            });
            continue;
          }

          if (collection === 'albums' && ref.field === 'photos') {
            manyRefs.photos = manyRefs.photos ?? [];
            manyRefs.photos.push(targetNum);
          } else {
            data[ref.field] = targetNum;
          }
        }

        for (const [k, vals] of Object.entries(manyRefs)) {
          data[k] = vals;
        }

        if (hasUnresolved) {
          summary.skipped += 1;
          continue;
        }

        const existing = await findSourceMapping(
          payload,
          rec.source_type,
          rec.source_id,
        );
        if (existing) {
          if (existing.targetCollection !== collection) {
            throw new Error(
              `${rec.source_type}:${rec.source_id} mapped to ${existing.targetCollection}`,
            );
          }
          const mediaFields = (rec.references ?? [])
            .filter(
              (ref) =>
                ref.source_type === 'file' &&
                ref.target_collection === 'media' &&
                (collection === 'teams' || collection === 'venues'),
            )
            .map((ref) => ref.field);
          if (mediaFields.length > 0) {
            const selectedMediaFields = Object.fromEntries(
              mediaFields.map((field) => [field, true]),
            );
            const target = await payload.findByID({
              collection,
              id: existing.targetId,
              depth: 0,
              overrideAccess: true,
              select: selectedMediaFields,
            });
            const targetFields = target as unknown as Record<string, unknown>;
            const editorSelectedFields = new Set(
              mediaFields.filter((field) =>
                hasRelationshipValue(targetFields[field]),
              ),
            );
            // Preserve editor-selected images over Drupal references.
            data = Object.fromEntries(
              Object.entries(data).filter(
                ([field]) => !editorSelectedFields.has(field),
              ),
            );
          }
          if ((existing.sourceUpdatedAt ?? undefined) === rec.updated_at) {
            const pendingMediaFields = Object.keys(data).filter((field) =>
              (rec.references ?? []).some(
                (ref) => ref.field === field && ref.source_type === 'file',
              ),
            );
            if (pendingMediaFields.length > 0) {
              if (opts.apply) {
                await payload.update({
                  collection,
                  id: existing.targetId,
                  data: Object.fromEntries(
                    pendingMediaFields.map((field) => [field, data[field]]),
                  ),
                  overrideAccess: true,
                });
              }
              summary.updated += 1;
            } else {
              summary.unchanged += 1;
            }
          } else {
            if (opts.apply) {
              await payload.update({
                collection,
                id: existing.targetId,
                data,
                draft: false,
                overrideAccess: true,
              });
              await updateSourceMapping(payload, existing.id, {
                sourceUpdatedAt: rec.updated_at,
                importRun: runId,
              });
            }
            summary.updated += 1;
          }
        } else {
          if (opts.apply) {
            const created = await payload.create({
              collection,
              data: data as never,
              draft: false,
              overrideAccess: true,
            });
            await createSourceMapping(payload, {
              sourceType: rec.source_type,
              sourceId: rec.source_id,
              targetCollection: collection,
              targetId: String(created.id),
              sourceUpdatedAt: rec.updated_at,
              importRun: runId,
            });
          }
          summary.created += 1;
        }
      }

      contentSummaries[collection] = summary;
    };

    if (opts.newsPath) {
      const newsRecords = JSON.parse(
        readFileSync(opts.newsPath, 'utf8'),
      ) as ExtractedRecord[];
      await importCollection('news', newsRecords);
    }

    if (opts.albumsPath) {
      const albumRecords = JSON.parse(
        readFileSync(opts.albumsPath, 'utf8'),
      ) as ExtractedRecord[];
      await importCollection('albums', albumRecords);
    }

    const playerPhotos = {
      linked: 0,
      unchanged: 0,
      preserved: 0,
      unresolved: [] as { uid: number; fid: number }[],
    };
    for (const player of players) {
      if (
        !['active', 'reserve'].includes(player.player_status) ||
        !player.legacy_picture_fid
      ) {
        continue;
      }
      const result = await linkPlayerPhoto(
        payload,
        player.uid,
        player.legacy_picture_fid,
        !opts.apply,
        !opts.apply
          ? dryRunFileIdMap.get(String(player.legacy_picture_fid))
          : undefined,
      );
      if (result === 'unresolved') {
        playerPhotos.unresolved.push({
          uid: player.uid,
          fid: player.legacy_picture_fid,
        });
      } else {
        playerPhotos[result] += 1;
      }
    }

    if (opts.teamsPath) {
      const teamRecords = JSON.parse(
        readFileSync(opts.teamsPath, 'utf8'),
      ) as ExtractedRecord[];
      await importCollection('teams', teamRecords);
    }

    if (opts.venuesPath) {
      const venueRecords = JSON.parse(
        readFileSync(opts.venuesPath, 'utf8'),
      ) as ExtractedRecord[];
      await importCollection('venues', venueRecords);
    }

    const finishedAt = new Date().toISOString();
    const report = {
      runId,
      environment: opts.environment,
      dryRun: !opts.apply,
      startedAt,
      finishedAt,
      media: mediaSummary,
      playerPhotos,
      collections: contentSummaries,
    };

    if (opts.apply) {
      const runDocs = await payload.find({
        collection: 'import-runs',
        where: { runId: { equals: runId } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      });
      if (runDocs.docs[0]) {
        await payload.update({
          collection: 'import-runs',
          id: runDocs.docs[0].id,
          data: {
            status: 'completed',
            finishedAt,
            summary: report,
          },
          overrideAccess: true,
        });
      }
    }

    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
    await payload.destroy();
  }
}

await run();
