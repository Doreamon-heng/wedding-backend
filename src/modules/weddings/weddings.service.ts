import { randomUUID } from 'node:crypto';
import type { PoolClient, QueryResultRow } from 'pg';

import { pool } from '../../config/database.js';
import { AppError } from '../../middlewares/error-handler.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { reportsService } from '../reports/reports.service.js';

type WeddingUser = {
  id: string;
  role: string;
  weddingIds: string[];
  accountType?: string;
};

type WeddingRow = QueryResultRow & {
  id: string;
  data: Record<string, any>;
  version: number;
  created_at: Date | string;
  updated_at: Date | string | null;
};

type WeddingInput = Record<string, unknown>;

const OWNER_FIELDS = [
  'groom',
  'bride',
  'ownersArchivedAt',
  'groomNameKh',
  'groomNameEn',
  'groomNameZh',
  'brideNameKh',
  'brideNameEn',
  'brideNameZh',
];

function mapWedding(row: WeddingRow) {
  return {
    ...row.data,
    id: row.id,
    _id: row.id,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function weddingForRole(wedding: ReturnType<typeof mapWedding>, role: string) {
  const data = structuredClone(wedding) as Record<string, unknown>;

  if (role === 'staff' || role === 'accountant') {
    for (const side of ['groom', 'bride'] as const) {
      const owner = data[side];

      if (
        owner !== null &&
        typeof owner === 'object' &&
        !Array.isArray(owner)
      ) {
        const ownerData = owner as Record<string, unknown>;

        delete ownerData.phone;
        delete ownerData.address;
        delete ownerData.photo;
      }
    }
  }

  return data;
}

function hasOwnerFields(input: WeddingInput): boolean {
  return OWNER_FIELDS.some((key) => key in input);
}

function validateDate(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const date = new Date(String(value));

  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, `Invalid ${field}`);
  }

  return date.toISOString();
}

async function findWedding(id: string): Promise<WeddingRow | null> {
  const result = await pool.query<WeddingRow>(
    `
      SELECT id, data, version, created_at, updated_at
      FROM weddings
      WHERE id = $1
      LIMIT 1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

async function weddingExists(id: string): Promise<boolean> {
  const result = await pool.query(
    `
      SELECT 1
      FROM weddings
      WHERE id = $1
        AND COALESCE(data->>'archivedAt', '') = ''
      LIMIT 1
    `,
    [id],
  );

  return result.rowCount === 1;
}

async function canAccessWedding(
  id: string,
  user: WeddingUser,
): Promise<boolean> {
  if (user.role === 'admin') return true;

  if (user.weddingIds.includes(id)) return true;

  const result = await pool.query(
    `
      SELECT 1
      FROM weddings
      WHERE id = $1
        AND created_by = $2
      LIMIT 1
    `,
    [id, user.id],
  );

  return result.rowCount === 1;
}

function assertOwnerPermission(input: WeddingInput, role: string): void {
  if (role !== 'admin' && hasOwnerFields(input)) {
    throw new AppError(403, 'Only administrators can manage wedding owners');
  }
}

async function insertWedding(
  client: PoolClient,
  input: WeddingInput,
  createdBy: string,
): Promise<WeddingRow> {
  const id = randomUUID();

  const data = {
    ...input,
    id,
    _id: id,
    createdBy,
    archivedAt: null,
    version: 0,
  };

  const result = await client.query<WeddingRow>(
    `
      INSERT INTO weddings (
        id,
        data,
        version,
        created_by,
        created_at,
        updated_at
      )
      VALUES ($1, $2::jsonb, 0, $3, NOW(), NOW())
      RETURNING id, data, version, created_at, updated_at
    `,
    [id, JSON.stringify(data), createdBy],
  );

  return result.rows[0]!;
}

export const weddingsService = {
  async list(user: WeddingUser, query: Record<string, unknown>) {
    const page = Math.max(1, Number(query.page) || 1);

    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));

    const offset = (page - 1) * limit;

    const values: unknown[] = [];
    const conditions: string[] = [`COALESCE(data->>'archivedAt', '') = ''`];

    const addValue = (value: unknown): string => {
      values.push(value);
      return `$${values.length}`;
    };

    if (user.role !== 'admin') {
      const userId = addValue(user.id);
      const weddingIds = addValue(user.weddingIds);

      conditions.push(`
        (
          created_by = ${userId}
          OR COALESCE(data->'weddingIds', '[]'::jsonb)
             ?| ARRAY(SELECT jsonb_array_elements_text(${weddingIds}::jsonb))
        )
      `);
    }

    if (query.status) {
      conditions.push(`data->>'status' = ${addValue(String(query.status))}`);
    }

    if (query.from) {
      const from = validateDate(query.from, 'start date');

      if (from) {
        conditions.push(
          `(data->>'weddingDate')::timestamptz >= ${addValue(from)}::timestamptz`,
        );
      }
    }

    if (query.to) {
      const to = validateDate(query.to, 'end date');

      if (to) {
        conditions.push(
          `(data->>'weddingDate')::timestamptz <= ${addValue(to)}::timestamptz`,
        );
      }
    }

    if (query.search) {
      const search = addValue(`%${String(query.search).trim()}%`);

      conditions.push(`
        (
          data->>'groomNameKh' ILIKE ${search}
          OR data->>'groomNameEn' ILIKE ${search}
          OR data->>'brideNameKh' ILIKE ${search}
          OR data->>'brideNameEn' ILIKE ${search}
          OR data->>'venue' ILIKE ${search}
        )
      `);
    }

    const where = conditions.join(' AND ');

    const countResult = await pool.query<{ total: string }>(
      `
        SELECT COUNT(*) AS total
        FROM weddings
        WHERE ${where}
      `,
      values,
    );

    const total = Number(countResult.rows[0]?.total ?? 0);

    const dataValues = [...values];
    dataValues.push(limit, offset);

    const dataResult = await pool.query<WeddingRow>(
      `
        SELECT id, data, version, created_at, updated_at
        FROM weddings
        WHERE ${where}
        ORDER BY created_at DESC
        LIMIT $${dataValues.length - 1}
        OFFSET $${dataValues.length}
      `,
      dataValues,
    );

    return {
      data: dataResult.rows.map((row) =>
        weddingForRole(mapWedding(row), user.role),
      ),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async get(id: string, user: WeddingUser) {
    if (!(await canAccessWedding(id, user))) {
      throw new AppError(404, 'Wedding not found');
    }

    const result = await pool.query<WeddingRow>(
      `
        SELECT id, data, version, created_at, updated_at
        FROM weddings
        WHERE id = $1
          AND COALESCE(data->>'archivedAt', '') = ''
        LIMIT 1
      `,
      [id],
    );

    const row = result.rows[0];

    if (!row) {
      throw new AppError(404, 'Wedding not found');
    }

    return weddingForRole(mapWedding(row), user.role);
  },

  async statistics(id: string, user: WeddingUser) {
    const wedding = await this.get(id, user);

    const [guestResult, giftResult, financial] = await Promise.all([
      pool.query<{ total: string }>(
        `
          SELECT COUNT(*) AS total
          FROM wedding_participations
          WHERE wedding_id = $1
            AND COALESCE(data->>'archivedAt', '') = ''
        `,
        [id],
      ),

      pool.query<{ total: string }>(
        `
          SELECT COUNT(*) AS total
          FROM gift_records
          WHERE wedding_id = $1
            AND COALESCE(data->>'deletedAt', '') = ''
        `,
        [id],
      ),

      reportsService.summary(id, user),
    ]);

    return {
      weddingId: wedding.id,
      guestCount: Number(guestResult.rows[0]?.total ?? 0),
      giftCount: Number(giftResult.rows[0]?.total ?? 0),
      financial,
    };
  },

  async create(input: WeddingInput, user: WeddingUser) {
    assertOwnerPermission(input, user.role);

    const client = await pool.connect();

    let wedding: WeddingRow;

    try {
      await client.query('BEGIN');

      wedding = await insertWedding(client, input, user.id);

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const result = mapWedding(wedding);

    await writeAudit({
      userId: user.id,
      weddingId: result.id,
      action: 'create',
      module: 'weddings',
      recordId: result.id,
      newData: result,
    });

    return result;
  },

  async createForOwner(input: WeddingInput, user: WeddingUser) {
    if (user.accountType !== 'weddingOwner') {
      throw new AppError(
        403,
        'Only Wedding Owner accounts can create a wedding this way',
      );
    }

    const client = await pool.connect();

    let wedding: WeddingRow;

    try {
      await client.query('BEGIN');

      const accountResult = await client.query(
        `
          SELECT id
          FROM users
          WHERE id = $1
            AND data->>'accountType' = 'weddingOwner'
            AND data->>'active' = 'true'
          FOR UPDATE
        `,
        [user.id],
      );

      if (accountResult.rowCount !== 1) {
        throw new AppError(403, 'Wedding Owner account is unavailable');
      }

      wedding = await insertWedding(
        client,
        {
          ...input,
          status: 'upcoming',
        },
        user.id,
      );

      await client.query(
        `
          UPDATE users
          SET
            data = jsonb_set(
              data,
              '{weddingIds}',
              COALESCE(data->'weddingIds', '[]'::jsonb)
                || jsonb_build_array($1::text),
              true
            ),
            version = version + 1,
            updated_at = NOW()
          WHERE id = $2
        `,
        [wedding.id, user.id],
      );

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const result = mapWedding(wedding);

    await writeAudit({
      userId: user.id,
      weddingId: result.id,
      action: 'create',
      module: 'weddings',
      recordId: result.id,
      newData: result,
    });

    return result;
  },

  async update(id: string, input: WeddingInput, user: WeddingUser) {
    if (!(await canAccessWedding(id, user))) {
      throw new AppError(404, 'Wedding not found');
    }

    assertOwnerPermission(input, user.role);

    const version = Number(input.version);

    if (!Number.isInteger(version) || version < 0) {
      throw new AppError(400, 'A valid wedding version is required');
    }

    const update = { ...input };
    delete update.version;

    const result = await pool.query<WeddingRow>(
      `
        UPDATE weddings
        SET
          data = data || $1::jsonb,
          version = version + 1,
          updated_at = NOW()
        WHERE id = $2
          AND version = $3
          AND COALESCE(data->>'archivedAt', '') = ''
        RETURNING id, data, version, created_at, updated_at
      `,
      [JSON.stringify(update), id, version],
    );

    const row = result.rows[0];

    if (!row) {
      if (!(await weddingExists(id))) {
        throw new AppError(404, 'Wedding not found');
      }

      throw new AppError(409, 'Wedding was modified; reload and retry');
    }

    const wedding = mapWedding(row);

    await writeAudit({
      userId: user.id,
      weddingId: id,
      action: 'update',
      module: 'weddings',
      recordId: id,
      newData: wedding,
    });

    return wedding;
  },

  async updateOwners(
    id: string,
    input: {
      groom: Record<string, unknown>;
      bride: Record<string, unknown>;
      version: number;
    },
    user: WeddingUser,
  ) {
    if (user.role !== 'admin') {
      throw new AppError(403, 'Only administrators can manage wedding owners');
    }

    const current = await findWedding(id);

    if (!current || current.data.archivedAt) {
      throw new AppError(404, 'Wedding not found');
    }

    if (current.version !== input.version) {
      throw new AppError(409, 'Wedding was modified; reload and retry');
    }

    const previousData = {
      groom: current.data.groom ?? {},
      bride: current.data.bride ?? {},
    };

    const result = await pool.query<WeddingRow>(
      `
        UPDATE weddings
        SET
          data = data || $1::jsonb,
          version = version + 1,
          updated_at = NOW()
        WHERE id = $2
          AND version = $3
          AND COALESCE(data->>'archivedAt', '') = ''
        RETURNING id, data, version, created_at, updated_at
      `,
      [
        JSON.stringify({
          groom: input.groom,
          bride: input.bride,
          ownersArchivedAt: null,
        }),
        id,
        input.version,
      ],
    );

    const row = result.rows[0];

    if (!row) {
      throw new AppError(409, 'Wedding was modified; reload and retry');
    }

    const updated = mapWedding(row);

    type WeddingWithOwners = ReturnType<typeof mapWedding> & {
      groom?: Record<string, unknown>;
      bride?: Record<string, unknown>;
    };

    const updatedWedding = updated as WeddingWithOwners;

    await writeAudit({
      userId: user.id,
      weddingId: id,
      action: 'update_owners',
      module: 'wedding_owners',
      recordId: id,
      previousData,
      newData: {
        groom: updatedWedding.groom ?? {},
        bride: updatedWedding.bride ?? {},
      },
    });

    return updated;
  },

  async archiveOwners(id: string, user: WeddingUser, restore = false) {
    if (user.role !== 'admin') {
      throw new AppError(403, 'Only administrators can manage wedding owners');
    }

    const current = await findWedding(id);

    if (!current || current.data.archivedAt) {
      throw new AppError(404, 'Wedding not found');
    }

    const previousData = {
      groom: current.data.groom,
      bride: current.data.bride,
      ownersArchivedAt: current.data.ownersArchivedAt,
    };

    const ownersArchivedAt = restore ? null : new Date().toISOString();

    const result = await pool.query<WeddingRow>(
      `
        UPDATE weddings
        SET
          data = jsonb_set(
            data,
            '{ownersArchivedAt}',
            $1::jsonb,
            true
          ),
          version = version + 1,
          updated_at = NOW()
        WHERE id = $2
          AND version = $3
          AND COALESCE(data->>'archivedAt', '') = ''
        RETURNING id, data, version, created_at, updated_at
      `,
      [JSON.stringify(ownersArchivedAt), id, current.version],
    );

    type WeddingWithOwners = ReturnType<typeof mapWedding> & {
      groom?: Record<string, unknown>;
      bride?: Record<string, unknown>;
      ownersArchivedAt?: string | Date | null;
    };

    const row = result.rows[0];

    if (!row) {
      throw new AppError(404, 'Wedding not found or update failed.');
    }

    const updated = mapWedding(row) as WeddingWithOwners;

    await writeAudit({
      userId: user.id,
      weddingId: id,
      action: restore ? 'restore_owners' : 'archive_owners',
      module: 'wedding_owners',
      recordId: id,
      previousData,
      newData: {
        groom: updated.groom ?? {},
        bride: updated.bride ?? {},
        ownersArchivedAt: updated.ownersArchivedAt ?? null,
      },
    });

    return updated;
  },

  async archive(id: string, user: WeddingUser) {
    if (!(await canAccessWedding(id, user))) {
      throw new AppError(404, 'Wedding not found');
    }

    const archivedAt = new Date().toISOString();

    const result = await pool.query<WeddingRow>(
      `
        UPDATE weddings
        SET
          data = jsonb_set(
            data,
            '{archivedAt}',
            to_jsonb($1::text),
            true
          ),
          version = version + 1,
          updated_at = NOW()
        WHERE id = $2
          AND COALESCE(data->>'archivedAt', '') = ''
        RETURNING id, data, version, created_at, updated_at
      `,
      [archivedAt, id],
    );

    const row = result.rows[0];

    if (!row) {
      throw new AppError(404, 'Wedding not found');
    }

    const wedding = mapWedding(row);

    await writeAudit({
      userId: user.id,
      weddingId: id,
      action: 'archive',
      module: 'weddings',
      recordId: id,
    });

    return wedding;
  },
};
