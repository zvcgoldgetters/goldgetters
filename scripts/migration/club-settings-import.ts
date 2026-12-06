/* eslint-disable @typescript-eslint/naming-convention, functional/no-loop-statements, functional/immutable-data -- Resolve all reviewed references in one transaction. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  commitTransaction,
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
} from 'payload';
import { rollbackDryRun } from './payload-adapter';

const relationships = {
  currentTeam: 'teams',
  currentSeason: 'seasons',
  currentLeague: 'leagues',
  defaultVenue: 'venues',
} as const;
const scalarFields = ['clubName', 'contactEmail', 'contactPhone', 'timezone'];
type Relationship = keyof typeof relationships;
type Reference = { source_type: string; source_id: string };
export type Projection = {
  data: Record<string, string>;
  references: Partial<Record<Relationship, Reference>>;
};

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
export function parseProjection(input: unknown): Projection {
  if (
    !object(input) ||
    Object.keys(input).some((key) => !['data', 'references'].includes(key))
  ) {
    throw new Error('Invalid club settings projection');
  }
  const data = input.data ?? {};
  const references = input.references ?? {};
  if (
    !object(data) ||
    !object(references) ||
    Object.keys(data).some(
      (key) => !scalarFields.includes(key) || !nonempty(data[key]),
    ) ||
    Object.entries(references).some(
      ([field, ref]) =>
        !Object.hasOwn(relationships, field) ||
        !object(ref) ||
        Object.keys(ref).some(
          (key) => !['source_type', 'source_id'].includes(key),
        ) ||
        !nonempty(ref.source_type) ||
        !nonempty(ref.source_id),
    ) ||
    Object.keys(data).length + Object.keys(references).length === 0
  ) {
    throw new Error('Invalid club settings projection');
  }
  return {
    data: data as Record<string, string>,
    references,
  };
}

/** Read verified bytes only. Error messages must not contain private paths or values. */
export async function loadClubSettingsInput(configPath: string) {
  try {
    const config: unknown = JSON.parse(await readFile(configPath, 'utf8'));
    if (
      !object(config) ||
      config.schema_version !== 1 ||
      !['local', 'development', 'staging', 'production'].includes(
        String(config.environment),
      ) ||
      !nonempty(config.manifest_path) ||
      !nonempty(config.manifest_id) ||
      !nonempty(config.projection_path)
    ) {
      throw new Error();
    }
    const manifestBytes = await readFile(config.manifest_path);
    if (
      `sha256:${createHash('sha256').update(manifestBytes).digest('hex')}` !==
      config.manifest_id
    ) {
      throw new Error();
    }
    const manifest: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes),
    );
    if (
      !object(manifest) ||
      manifest.schema_version !== 1 ||
      !Array.isArray(manifest.artifacts) ||
      !nonempty(manifest.exported_at) ||
      !Number.isFinite(Date.parse(manifest.exported_at))
    ) {
      throw new Error();
    }
    const matches = manifest.artifacts.filter(
      (artifact: unknown) =>
        object(artifact) &&
        typeof artifact.path === 'string' &&
        resolve(artifact.path) === resolve(config.projection_path as string),
    );
    if (matches.length !== 1 || !object(matches[0])) {
      throw new Error();
    }
    const bytes = await readFile(config.projection_path);
    if (
      matches[0].size !== bytes.length ||
      matches[0].sha256 !== createHash('sha256').update(bytes).digest('hex')
    ) {
      throw new Error();
    }
    const projection = parseProjection(
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)),
    );
    return {
      environment: String(config.environment),
      projection,
      manifestId: config.manifest_id,
      sourceTimestamp: manifest.exported_at,
      targetDigest: config.target_sha256,
    };
  } catch {
    throw new Error('Invalid or unreadable club settings import input');
  }
}

/** All mappings and target records are checked before updating the singleton. */
export async function importClubSettings(
  payload: Payload,
  projection: Projection,
  dryRun: boolean,
) {
  const checked = parseProjection(projection);
  const req = await createLocalReq({}, payload);
  if (!(await initTransaction(req))) {
    throw new Error('A database transaction is required');
  }
  try {
    const data: Record<string, string | number> = { ...checked.data };
    for (const [field, ref] of Object.entries(checked.references)) {
      const collection = relationships[field as Relationship];
      const result = await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: ref.source_type } },
            { sourceId: { equals: ref.source_id } },
          ],
        },
        limit: 2,
        depth: 0,
        overrideAccess: true,
        req,
      });
      const mapping = result.docs[0];
      if (
        result.docs.length !== 1 ||
        mapping.targetCollection !== collection ||
        !Number.isSafeInteger(Number(mapping.targetId)) ||
        Number(mapping.targetId) <= 0 ||
        String(Number(mapping.targetId)) !== mapping.targetId
      ) {
        throw new Error(`Unresolved reference: ${field}`);
      }
      const id = Number(mapping.targetId);
      const target = await payload.find({
        collection,
        where: { id: { equals: id } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      });
      if (target.docs.length !== 1) {
        throw new Error(`Unresolved reference: ${field}`);
      }
      data[field] = id;
    }
    const current = await payload.findGlobal({
      slug: 'club-settings',
      depth: 0,
      overrideAccess: true,
      req,
    });
    const changed = Object.entries(data).some(
      ([key, value]) =>
        (current as unknown as Record<string, unknown>)[key] !== value,
    );
    if (changed) {
      await payload.updateGlobal({
        slug: 'club-settings',
        data,
        depth: 0,
        overrideAccess: true,
        req,
      });
    }
    if (dryRun) {
      await rollbackDryRun(req);
    } else {
      await commitTransaction(req);
    }
    if (!dryRun && changed) {
      const verified = await payload.findGlobal({
        slug: 'club-settings',
        depth: 0,
        overrideAccess: true,
      });
      if (
        Object.entries(data).some(
          ([key, value]) =>
            (verified as unknown as Record<string, unknown>)[key] !== value,
        )
      ) {
        throw new Error('Commit verification failed');
      }
    }
    return { action: changed ? 'update' : 'unchanged', dryRun } as const;
  } catch (error) {
    await killTransaction(req);
    if (
      error instanceof Error &&
      (error.message.startsWith('Unresolved reference: ') ||
        error.message === 'Commit verification failed')
    ) {
      throw error;
    }
    throw new Error('Club settings import failed');
  }
}
