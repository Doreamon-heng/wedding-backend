import { randomUUID } from 'node:crypto';
import { pool } from '../../config/database.js';
function mapUser(row) {
    if (!row)
        return null;
    return {
        ...row.data,
        id: row.id,
        _id: row.id,
    };
}
export const userRepository = {
    async findByEmail(email) {
        const result = await pool.query(`SELECT id, data
       FROM users
       WHERE lower(email) = lower($1)
       LIMIT 1`, [email.trim()]);
        return mapUser(result.rows[0]);
    },
    async findById(id) {
        const result = await pool.query(`SELECT id, data FROM users WHERE id = $1 LIMIT 1`, [id]);
        return mapUser(result.rows[0]);
    },
    async create(input) {
        const id = randomUUID();
        const email = input.email.trim().toLowerCase();
        const data = {
            name: input.name.trim(),
            email,
            passwordHash: input.passwordHash,
            phone: input.phone ?? '',
            role: input.role,
            accountType: input.accountType ?? 'system',
            weddingIds: input.weddingIds,
            active: true,
            permissions: [],
            passwordChangedAt: new Date().toISOString(),
            tokenVersion: 0,
            lastLoginAt: null,
            passwordResetHash: null,
            passwordResetExpiresAt: null,
        };
        const result = await pool.query(`INSERT INTO users (id, email, data, version, created_at, updated_at)
       VALUES ($1, $2, $3::jsonb, 0, NOW(), NOW())
       RETURNING id, data`, [id, email, JSON.stringify(data)]);
        return mapUser(result.rows[0]);
    },
};
//# sourceMappingURL=user.repository.js.map