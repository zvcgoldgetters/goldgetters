import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import r2IncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache';
import doShardedTagCache from '@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache';
import durableQueue from '@opennextjs/cloudflare/overrides/queue/do-queue';

const config = defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  tagCache: doShardedTagCache({ baseShardSize: 4 }),
  queue: durableQueue,
});

export default {
  ...config,
  buildCommand: 'npm run cloudflare:next-build',
};
