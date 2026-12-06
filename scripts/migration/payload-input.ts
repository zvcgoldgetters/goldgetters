/* eslint-disable functional/no-loop-statements, functional/immutable-data, functional/no-let -- Validate and collect manifest entries in order before any import. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ImportRecord } from './payload-adapter';

const supported = new Set(['teams', 'venues', 'leagues', 'seasons', 'players']);
const environments = new Set(['local', 'development', 'staging', 'production']);

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function required(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('Invalid import input');
  }
  return value;
}

/** Load the same bytes whose digest was verified, without logging source values. */
// The checks form one fail-closed validation boundary for untrusted input.
// eslint-disable-next-line complexity
export async function loadPayloadInput(configPath: string) {
  const raw: unknown = JSON.parse(await readFile(configPath, 'utf8'));
  if (
    !object(raw) ||
    raw.schema_version !== 1 ||
    !Array.isArray(raw.collections)
  ) {
    throw new Error('Invalid import configuration');
  }
  if (raw.collections.length === 0) {
    throw new Error('At least one collection is required');
  }
  const environment = required(raw.environment);
  const manifestId = required(raw.manifest_id);
  const manifestBytes = await readFile(required(raw.manifest_path));
  const actualManifestId = `sha256:${createHash('sha256').update(manifestBytes).digest('hex')}`;
  if (manifestId !== actualManifestId) {
    throw new Error('Manifest ID mismatch');
  }
  const manifest: unknown = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes),
  );
  if (
    !object(manifest) ||
    manifest.schema_version !== 1 ||
    !Array.isArray(manifest.artifacts)
  ) {
    throw new Error('Invalid manifest');
  }
  const sourceTimestamp = required(manifest.exported_at);
  if (!Number.isFinite(Date.parse(sourceTimestamp))) {
    throw new Error('Invalid export timestamp');
  }
  if (!environments.has(environment)) {
    throw new Error('Invalid import environment');
  }
  const verified = new Map<string, Buffer>();
  for (const artifact of manifest.artifacts) {
    if (!object(artifact)) {
      throw new Error('Invalid artifact');
    }
    const path = resolve(required(artifact.path));
    const digest = required(artifact.sha256).toLowerCase();
    const content = await readFile(path);
    if (
      !Number.isSafeInteger(artifact.size) ||
      artifact.size !== content.length ||
      !/^[0-9a-f]{64}$/.test(digest) ||
      createHash('sha256').update(content).digest('hex') !== digest
    ) {
      throw new Error('Artifact checksum or size mismatch');
    }
    verified.set(path, content);
  }
  const records: ImportRecord[] = [];
  const identities = new Set<string>();
  for (const collection of raw.collections) {
    if (!object(collection)) {
      throw new Error('Invalid collection');
    }
    const name = required(collection.name);
    if (!supported.has(name)) {
      throw new Error(`Unsupported target collection: ${name}`);
    }
    const content = verified.get(resolve(required(collection.path)));
    if (!content) {
      throw new Error('Collection input is not a verified artifact');
    }
    const text = new TextDecoder('utf-8', { fatal: true })
      .decode(content)
      .trim();
    let values: unknown;
    try {
      values = text ? JSON.parse(text) : [];
    } catch {
      values = text
        .split('\n')
        .filter(Boolean)
        .map((line): unknown => JSON.parse(line) as unknown);
    }
    const rows = Array.isArray(values) ? values : [values];
    for (const row of rows) {
      if (!object(row) || !object(row.data)) {
        throw new Error('Invalid source record');
      }
      const data = row.data;
      const relationshipFields: Record<string, string[]> = {
        teams: ['league', 'players'],
        seasons: ['teams'],
        players: ['team', 'user'],
      };
      if (
        (relationshipFields[name] ?? []).some(
          (field) =>
            Object.hasOwn(data as object, field) &&
            !(name === 'players' && field === 'team' && data.team === null),
        )
      ) {
        throw new Error('Relationship values must use source references');
      }
      if (
        name === 'players' &&
        Object.keys(data).some(
          (field) => !['name', 'status', 'shirtNumber', 'team'].includes(field),
        )
      ) {
        throw new Error('Unsupported player field');
      }
      if (
        name === 'players' &&
        data.shirtNumber !== undefined &&
        data.shirtNumber !== null &&
        (typeof data.shirtNumber !== 'number' ||
          !Number.isSafeInteger(data.shirtNumber) ||
          data.shirtNumber < 0)
      ) {
        throw new Error('Invalid shirt number');
      }
      const sourceType = required(row.source_type);
      const sourceId = required(row.source_id);
      const identity = JSON.stringify([sourceType, sourceId]);
      if (identities.has(identity)) {
        throw new Error('Duplicate source identity');
      }
      identities.add(identity);
      const nameValue = required(data.name);
      if (row.references !== undefined && !Array.isArray(row.references)) {
        throw new Error('Invalid references');
      }
      const references = (row.references ?? []).map((reference: unknown) => {
        if (!object(reference)) {
          throw new Error('Invalid reference');
        }
        const field = required(reference.field);
        const targetCollection = required(reference.target_collection);
        if (
          !(
            name === 'teams' &&
            field === 'league' &&
            targetCollection === 'leagues'
          ) &&
          !(
            name === 'players' &&
            field === 'team' &&
            targetCollection === 'teams'
          )
        ) {
          throw new Error('Unsupported relationship');
        }
        return {
          field,
          sourceType: required(reference.source_type),
          sourceId: required(reference.source_id),
          targetCollection,
        };
      });
      if (
        name === 'players' &&
        data.team === null &&
        references.some((reference) => reference.field === 'team')
      ) {
        throw new Error('Cannot clear and assign team together');
      }
      if (
        new Set(references.map((reference) => reference.field)).size !==
        references.length
      ) {
        throw new Error('Duplicate relationship field');
      }
      records.push({
        collection: name as ImportRecord['collection'],
        sourceType,
        sourceId,
        sourceUpdatedAt:
          row.updated_at === undefined ? undefined : required(row.updated_at),
        data: { ...data, name: nameValue },
        references,
      });
    }
  }
  return { environment, manifestId, sourceTimestamp, records };
}
