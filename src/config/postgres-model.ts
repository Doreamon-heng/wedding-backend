import { randomUUID } from 'node:crypto';
import type { PoolClient, QueryResultRow } from 'pg';
import { pool } from './database.js';

type QueryClient = Pick<PoolClient, 'query'>;
type DocumentData = Record<string, unknown>;

export type PgSession = {
  client: PoolClient;
  withTransaction<T>(work: () => Promise<T>): Promise<T>;
};

export function isValidObjectId(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

export const ObjectId = {
  fromString(value: string): string {
    if (!isValidObjectId(value)) throw new Error('Invalid UUID');
    return value;
  },
};

export const Decimal128 = {
  fromString(value: string): string {
    return value;
  },
};

export async function startSession(): Promise<PgSession> {
  const client = await pool.connect();

  return {
    client,
    async withTransaction<T>(work: () => Promise<T>): Promise<T> {
      await client.query('BEGIN');

      try {
        const result = await work();
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    },
  };
}

export async function endSession(session: PgSession): Promise<void> {
  session.client.release();
}

type ModelOptions = {
  table: string;
  population?: Record<string, { model: PgModel; foreignKey: string }>;
};

type StoredRow = QueryResultRow & {
  id: string;
  data: DocumentData;
  version: number;
  created_at: Date;
  updated_at: Date | null;
};

function valueAt(data: DocumentData, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => {
    if (typeof value !== 'object' || value === null) return undefined;
    return (value as Record<string, unknown>)[key];
  }, data);
}

function dateValue(value: unknown): unknown {
  return value instanceof Date ? value.toISOString() : value;
}

function matches(data: DocumentData, filter: Record<string, unknown>): boolean {
  if (
    '$and' in filter &&
    !(filter.$and as Record<string, unknown>[]).every((item) =>
      matches(data, item),
    )
  ) {
    return false;
  }

  if (
    '$or' in filter &&
    !(filter.$or as Record<string, unknown>[]).some((item) =>
      matches(data, item),
    )
  ) {
    return false;
  }

  return Object.entries(filter).every(([path, expected]) => {
    if (path.startsWith('$')) return true;

    const actual = path === '_id' ? data.id : valueAt(data, path);

    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      const operators = expected as Record<string, unknown>;

      return Object.entries(operators).every(([operator, operand]) => {
        if (operator === '$in') {
          return (operand as unknown[]).some(
            (item) => String(item) === String(actual),
          );
        }

        if (operator === '$nin') {
          return !(operand as unknown[]).some(
            (item) => String(item) === String(actual),
          );
        }

        if (operator === '$ne') {
          return String(actual) !== String(operand);
        }

        if (operator === '$gt') {
          return String(actual) > String(operand);
        }

        if (operator === '$gte') {
          return String(actual) >= String(operand);
        }

        if (operator === '$lt') {
          return String(actual) < String(operand);
        }

        if (operator === '$lte') {
          return String(actual) <= String(operand);
        }

        if (operator === '$regex') {
          return new RegExp(
            String(operand),
            String(operators.$options ?? ''),
          ).test(String(actual ?? ''));
        }

        if (operator === '$exists') {
          return (actual !== undefined) === Boolean(operand);
        }

        return true;
      });
    }

    return String(actual ?? null) === String(expected ?? null);
  });
}

function normalizeData(input: DocumentData): DocumentData {
  const data = { ...input };

  delete data.id;
  delete data._id;
  delete data.version;
  delete data.createdAt;
  delete data.updatedAt;

  return JSON.parse(
    JSON.stringify(data, (_key, value) =>
      value instanceof Date ? value.toISOString() : value,
    ),
  ) as DocumentData;
}

function rowToData(row: StoredRow): DocumentData {
  return {
    ...row.data,
    id: row.id,
    _id: row.id,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

class PgDocument {
  constructor(
    private readonly model: PgModel,
    private data: DocumentData,
    private readonly session?: PgSession,
  ) {
    Object.assign(this, data);
  }

  get id(): string {
    return String(this.data.id);
  }

  get _id(): string {
    return this.id;
  }

  toObject(): DocumentData {
    return { ...this.data };
  }

  async save(): Promise<this> {
    const data = normalizeData(this.data);
    const id = this.id;

    const result = await (this.session?.client ?? pool).query<StoredRow>(
      `UPDATE ${this.model.table}
       SET data = $1::jsonb,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(data), id],
    );

    if (!result.rows[0]) {
      throw new Error('Document no longer exists');
    }

    this.data = rowToData(result.rows[0]);
    Object.assign(this, this.data);

    return this;
  }
}

class PgQuery {
  private filter: Record<string, unknown> = {};
  private sortSpec: Record<string, 1 | -1> = {};
  private skipCount = 0;
  private limitCount?: number;
  private selected?: string;
  private populated?: string;

  // Renamed to avoid conflict with the session() method.
  private sessionContext: PgSession | undefined = undefined;

  constructor(private readonly model: PgModel) {}

  where(filter: Record<string, unknown>): this {
    this.filter = filter;
    return this;
  }

  sort(spec: Record<string, 1 | -1>): this {
    this.sortSpec = spec;
    return this;
  }

  skip(value: number): this {
    this.skipCount = value;
    return this;
  }

  limit(value: number): this {
    this.limitCount = value;
    return this;
  }

  select(value: string): this {
    this.selected = value;
    return this;
  }

  populate(value: string | { path: string }): this {
    this.populated = typeof value === 'string' ? value : value.path;
    return this;
  }

  session(value?: PgSession): this {
    this.sessionContext = value;
    return this;
  }

  async exec(): Promise<PgDocument[]> {
    const result = await (this.sessionContext?.client ?? pool).query<StoredRow>(
      `SELECT * FROM ${this.model.table}`,
    );

    let rows = result.rows.filter((row) =>
      matches(rowToData(row), this.filter),
    );

    const entries = Object.entries(this.sortSpec);

    rows.sort((left, right) => {
      for (const [path, direction] of entries) {
        const a = valueAt(rowToData(left), path);
        const b = valueAt(rowToData(right), path);

        if (a === b) continue;

        return (String(a ?? '') < String(b ?? '') ? -1 : 1) * direction;
      }

      return 0;
    });

    rows = rows.slice(
      this.skipCount,
      this.limitCount === undefined
        ? undefined
        : this.skipCount + this.limitCount,
    );

    return Promise.all(
      rows.map((row) =>
        this.model.hydrate(
          row,
          this.selected,
          this.populated,
          this.sessionContext,
        ),
      ),
    );
  }

  then<TResult1 = PgDocument[], TResult2 = never>(
    onfulfilled?:
      | ((value: PgDocument[]) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.exec().then(onfulfilled ?? undefined, onrejected ?? undefined);
  }
}

export class PgModel {
  constructor(
    public readonly table: string,
    private readonly options: ModelOptions = { table },
  ) {}

  async create(
    input: DocumentData | DocumentData[],
    session?: PgSession,
  ): Promise<PgDocument | PgDocument[]> {
    const values = Array.isArray(input) ? input : [input];

    const documents = await Promise.all(
      values.map((value) => this.insert(value, session)),
    );

    return Array.isArray(input) ? documents : documents[0]!;
  }

  private async insert(
    input: DocumentData,
    session?: PgSession,
  ): Promise<PgDocument> {
    const id = String(input.id ?? input._id ?? randomUUID());

    const data = normalizeData({
      ...input,
      id,
      _id: id,
    });

    const fields = this.columnValues(id, data);
    const columns = ['id', ...Object.keys(fields)];
    const placeholders = columns.map((_column, index) => `$${index + 1}`);

    const result = await (session?.client ?? pool).query<StoredRow>(
      `INSERT INTO ${this.table}
       (${columns.join(', ')})
       VALUES (${placeholders.join(', ')})
       RETURNING *`,
      [id, ...Object.values(fields)],
    );

    return this.hydrate(result.rows[0]!, undefined, undefined, session);
  }

  private columnValues(
    _id: string,
    data: DocumentData,
  ): Record<string, unknown> {
    const common = {
      data: JSON.stringify(data),
      version: 0,
    };

    if (this.table === 'users') {
      return {
        ...common,
        email: String(data.email).toLowerCase(),
      };
    }

    if (this.table === 'refresh_tokens') {
      return {
        ...common,
        user_id: data.userId,
        token_hash: data.tokenHash,
      };
    }

    if (this.table === 'weddings') {
      return { ...common, created_by: data.createdBy };
    }

    if (this.table === 'guests') {
      return { ...common, created_by: data.createdBy };
    }

    if (this.table === 'wedding_participations') {
      return {
        ...common,
        wedding_id: data.weddingId,
        guest_id: data.guestId,
        created_by: data.createdBy,
      };
    }

    if (this.table === 'gift_records') {
      return {
        ...common,
        record_id: data.recordId,
        wedding_id: data.weddingId,
        guest_id: data.guestId,
        participation_id: data.participationId,
        recorded_by: data.recordedBy,
      };
    }

    if (this.table === 'audit_logs') {
      return {
        ...common,
        user_id: data.userId ?? null,
        wedding_id: data.weddingId ?? null,
      };
    }

    if (this.table === 'sync_operations') {
      return {
        ...common,
        user_id: data.userId,
        idempotency_key: data.idempotencyKey,
        operation_id: data.operationId,
      };
    }

    if (this.table === 'backup_records') {
      return {
        ...common,
        external_id: data.externalId,
        initiated_by: data.initiatedBy,
      };
    }

    return common;
  }

  find(filter: Record<string, unknown> = {}): PgQuery {
    return new PgQuery(this).where(filter);
  }

  findOne(filter: Record<string, unknown>): PgQuery {
    return new PgQuery(this).where(filter).limit(1);
  }

  findById(id: string): PgQuery {
    return this.findOne({ _id: id });
  }

  async findOneAndUpdate(
    filter: Record<string, unknown>,
    update: {
      $set?: DocumentData;
      $inc?: DocumentData;
    },
    options: {
      new?: boolean;
      session?: PgSession;
    } = {},
  ): Promise<PgDocument | null> {
    const current = await this.find(filter).session(options.session).exec();

    const document = current[0];

    if (!document) return null;

    const data = document.toObject();

    Object.assign(data, update.$set ?? {});

    for (const [key, value] of Object.entries(update.$inc ?? {})) {
      data[key] = Number(data[key] ?? 0) + Number(value);
    }

    const result = await (options.session?.client ?? pool).query<StoredRow>(
      `UPDATE ${this.table}
       SET data = $1::jsonb,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [JSON.stringify(normalizeData(data)), document.id],
    );

    return result.rows[0]
      ? this.hydrate(result.rows[0], undefined, undefined, options.session)
      : null;
  }

  async updateOne(
    filter: Record<string, unknown>,
    update: {
      $set?: DocumentData;
      $inc?: DocumentData;
    },
    options: {
      session?: PgSession;
    } = {},
  ): Promise<{
    matchedCount: number;
    modifiedCount: number;
  }> {
    const document = await this.find(filter).session(options.session).exec();

    if (!document[0]) {
      return {
        matchedCount: 0,
        modifiedCount: 0,
      };
    }

    await this.findOneAndUpdate(
      filter,
      update,
      options.session ? { new: true, session: options.session } : { new: true },
    );

    return {
      matchedCount: 1,
      modifiedCount: 1,
    };
  }

  async updateMany(
    filter: Record<string, unknown>,
    update: {
      $set?: DocumentData;
      $inc?: DocumentData;
    },
    options: {
      session?: PgSession;
    } = {},
  ): Promise<{
    matchedCount: number;
    modifiedCount: number;
  }> {
    const documents = await this.find(filter).session(options.session).exec();

    for (const document of documents) {
      await this.findOneAndUpdate(
        { _id: document.id },
        update,
        options.session
          ? { new: true, session: options.session }
          : { new: true },
      );
    }

    return {
      matchedCount: documents.length,
      modifiedCount: documents.length,
    };
  }

  async countDocuments(filter: Record<string, unknown> = {}): Promise<number> {
    return (await this.find(filter).exec()).length;
  }

  async exists(
    filter: Record<string, unknown>,
  ): Promise<{ _id: string } | null> {
    const document = await this.findOne(filter).exec();

    return document[0] ? { _id: document[0].id } : null;
  }

  async deleteOne(
    filter: Record<string, unknown>,
  ): Promise<{ deletedCount: number }> {
    const document = await this.findOne(filter).exec();

    if (!document[0]) {
      return { deletedCount: 0 };
    }

    await pool.query(`DELETE FROM ${this.table} WHERE id = $1`, [
      document[0].id,
    ]);

    return { deletedCount: 1 };
  }

  async aggregate(
    pipeline: Record<string, unknown>[],
  ): Promise<Record<string, unknown>[]> {
    const documents = (await this.find().exec()).map((document) =>
      document.toObject(),
    );

    let rows = documents;

    for (const stage of pipeline) {
      if ('$match' in stage) {
        rows = rows.filter((row) =>
          matches(row, stage.$match as Record<string, unknown>),
        );
      }

      if ('$group' in stage) {
        const group = stage.$group as Record<string, unknown>;
        const keyExpression = group._id;

        const groups = new Map<string, Record<string, unknown>>();

        for (const row of rows) {
          const key =
            typeof keyExpression === 'string'
              ? String(valueAt(row, keyExpression.replace('$', '')) ?? '')
              : (JSON.stringify(keyExpression) ?? String(keyExpression));

          const accumulator = groups.get(key) ?? {
            _id: keyExpression,
          };

          for (const [field, expression] of Object.entries(group).filter(
            ([name]) => name !== '_id',
          )) {
            const operation = expression as Record<string, unknown>;

            if ('$sum' in operation) {
              accumulator[field] =
                Number(accumulator[field] ?? 0) +
                (operation.$sum === 1
                  ? 1
                  : Number(
                      valueAt(row, String(operation.$sum).replace('$', '')) ??
                        0,
                    ));
            }
          }

          groups.set(key, accumulator);
        }

        rows = [...groups.values()];
      }
    }

    return rows;
  }

  async hydrate(
    row: StoredRow,
    selected?: string,
    populated?: string,
    session?: PgSession,
  ): Promise<PgDocument> {
    const data = rowToData(row);

    if (selected) {
      const excluded = selected
        .split(/\s+/)
        .filter((field) => field.startsWith('-'))
        .map((field) => field.slice(1));

      const included = selected
        .split(/\s+/)
        .filter((field) => !field.startsWith('-'));

      if (included.length) {
        for (const key of Object.keys(data)) {
          if (!included.includes(key) && key !== 'id' && key !== '_id') {
            delete data[key];
          }
        }
      }

      for (const key of excluded) {
        delete data[key];
      }
    }

    if (populated) {
      const population = this.options.population?.[populated];

      if (population) {
        const related = await population.model
          .findById(String(data[populated]))
          .session(session)
          .exec();

        if (related[0]) {
          data[populated] = related[0].toObject();
        }
      }
    }

    return new PgDocument(this, data, session);
  }
}
