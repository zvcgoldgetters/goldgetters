import { getPayload } from 'payload';

const PLAYER_ID_ARGUMENT_INDEX = 2;
const playerID = Number(process.argv[PLAYER_ID_ARGUMENT_INDEX]);
if (!Number.isSafeInteger(playerID) || playerID <= 0) {
  throw new Error('A valid player ID is required');
}

const { default: config } = await import('../../payload.config');
const payload = await getPayload({ config: await config });
const result = await (async () => {
  try {
    process.stdout.write('READY\n');
    const updated = await payload.update({
      collection: 'players',
      id: playerID,
      data: { photo: null },
      overrideAccess: true,
    });
    return { ok: true, photo: updated.photo ?? null };
  } catch (error) {
    return { ok: false, error: String(error) };
  } finally {
    await payload.destroy();
  }
})();
process.stdout.write(`RESULT:${JSON.stringify(result)}\n`);
