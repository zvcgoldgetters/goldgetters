/* Adapter sessions and the write queue are necessarily mutable. */
/* eslint-disable functional/no-let, functional/no-loop-statements, functional/immutable-data, @typescript-eslint/no-dynamic-delete */
import { randomUUID } from 'node:crypto';
import type { SQLiteAdapter } from '@payloadcms/db-sqlite';
import {
  type CollectionAfterOperationHook,
  type CollectionBeforeOperationHook,
  type Config,
  type Payload,
  type PayloadRequest,
  commitTransaction,
} from 'payload';

// SQLite allows one writer at a time. Hold the queue across the complete match
// transaction, while allowing its nested writes to use the owned session.
// The adapter implements upsert through updateOne, which is already guarded.
const beginMatchTransactions = new WeakMap<Payload, () => Promise<string>>();
const ownedRequests = new WeakMap<PayloadRequest, string>();
const writeMethods = [
  'create',
  'createGlobal',
  'createVersion',
  'createGlobalVersion',
  'updateOne',
  'updateMany',
  'updateGlobal',
  'updateVersion',
  'updateGlobalVersion',
  'updateJobs',
  'deleteOne',
  'deleteMany',
  'deleteVersions',
  'deleteGlobalVersions',
] as const;

export function withMatchTransactions(
  adapterFactory: Config['db'],
): Config['db'] {
  return {
    ...adapterFactory,
    init: (args) => {
      const adapter = adapterFactory.init(args);
      let tail = Promise.resolve();
      let activeId: string | undefined;
      let releaseTransaction: (() => void) | undefined;
      const acquire = async () => {
        const previous = tail;
        let release!: () => void;
        tail = new Promise<void>((resolve) => {
          release = resolve;
        });
        await previous;
        return release;
      };
      const sqlite = () => args.payload.db as unknown as SQLiteAdapter;
      const wrapped = {
        ...adapter,
        beginTransaction: () => Promise.resolve(null),
      };

      for (const name of writeMethods) {
        const original: unknown = Reflect.get(adapter, name);
        if (typeof original !== 'function') {
          continue;
        }
        Reflect.set(
          wrapped,
          name,
          async function (
            this: unknown,
            input: { req?: Partial<PayloadRequest> },
          ) {
            const id = await input.req?.transactionID;
            if (typeof id === 'string' || typeof id === 'number') {
              if (!Reflect.has(sqlite().sessions, id)) {
                throw new Error('Transaction session is no longer available.');
              }
              return (await Reflect.apply(original, this, [input])) as unknown;
            }
            const release = await acquire();
            try {
              return (await Reflect.apply(original, this, [input])) as unknown;
            } finally {
              release();
            }
          },
        );
      }

      beginMatchTransactions.set(args.payload, async () => {
        const release = await acquire();
        const db = sqlite();
        const id = `match-${randomUUID()}`;
        const ready =
          Promise.withResolvers<SQLiteAdapter['sessions'][string]['db']>();
        const finish = Promise.withResolvers<undefined>();
        const rollback = new Error('Match transaction rolled back');
        try {
          await db.initializing;
          const done = db.drizzle.transaction(async (tx) => {
            ready.resolve(
              tx as unknown as SQLiteAdapter['sessions'][string]['db'],
            );
            await finish.promise;
          });
          // Reject startup promptly, and retain the original commit error.
          void done.catch((error: unknown) => ready.reject(error));
          const transaction = await ready.promise;
          db.sessions[id] = {
            db: transaction,
            resolve: async () => {
              finish.resolve(undefined);
              await done;
            },
            reject: async () => {
              finish.reject(rollback);
              try {
                await done;
              } catch (error) {
                if (error !== rollback) {
                  throw error;
                }
              }
            },
          };
          activeId = id;
          releaseTransaction = release;
          return id;
        } catch (error) {
          release();
          throw error;
        }
      });

      const end = async (
        id: number | string | Promise<number | string>,
        commit: boolean,
      ) => {
        const resolved = await id;
        if (activeId === undefined || resolved !== activeId) {
          if (typeof resolved !== 'string' || !resolved.startsWith('match-')) {
            const method = commit
              ? adapter.commitTransaction
              : adapter.rollbackTransaction;
            return method.call(args.payload.db, resolved);
          }
          if (commit) {
            throw new Error(
              'Match transaction session is no longer available.',
            );
          }
          return;
        }
        const session = Reflect.get(sqlite().sessions, resolved) as
          SQLiteAdapter['sessions'][string] | undefined;
        try {
          if (!session) {
            throw new Error(
              'Match transaction session is no longer available.',
            );
          }
          if (commit) {
            await session.resolve();
          } else {
            await session.reject();
          }
        } finally {
          delete sqlite().sessions[resolved];
          activeId = undefined;
          releaseTransaction?.();
          releaseTransaction = undefined;
        }
      };
      Reflect.set(
        wrapped,
        'commitTransaction',
        (id: number | string | Promise<number | string>) => end(id, true),
      );
      Reflect.set(
        wrapped,
        'rollbackTransaction',
        (id: number | string | Promise<number | string>) => end(id, false),
      );
      return wrapped;
    },
  };
}

export const beginMatchCreate: CollectionBeforeOperationHook = async (args) => {
  const { req } = args;
  if (Reflect.get(args, 'operation') !== 'create') {
    return;
  }
  const existing = await req.transactionID;
  if (typeof existing === 'string' || typeof existing === 'number') {
    return;
  }
  const begin = beginMatchTransactions.get(req.payload);
  if (!begin) {
    throw new Error('Match transactions are not configured.');
  }
  const transactionID = await begin();
  Reflect.set(req, 'transactionID', transactionID);
  ownedRequests.set(req, transactionID);
};

export const commitMatchCreate: CollectionAfterOperationHook = async (args) => {
  const { req, result } = args;
  const ownedTransaction = ownedRequests.get(req);
  if (
    Reflect.get(args, 'operation') === 'create' &&
    ownedTransaction !== undefined
  ) {
    if ((await req.transactionID) !== ownedTransaction) {
      throw new Error('Match transaction was aborted.');
    }
    try {
      await commitTransaction(req);
    } finally {
      ownedRequests.delete(req);
    }
  }
  return result;
};
