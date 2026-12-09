module.exports = {
  name: '20261209171912-initial-wedding-gift-record',
  up: `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      data JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS weddings (
      id UUID PRIMARY KEY,
      created_by UUID NOT NULL REFERENCES users(id),
      data JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS guests (
      id UUID PRIMARY KEY,
      created_by UUID NOT NULL REFERENCES users(id),
      data JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS wedding_participations (
      id UUID PRIMARY KEY,
      wedding_id UUID NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      guest_id UUID NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      created_by UUID NOT NULL REFERENCES users(id),
      data JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (wedding_id, guest_id)
    );

    CREATE TABLE IF NOT EXISTS gift_records (
      id UUID PRIMARY KEY,
      record_id UUID NOT NULL UNIQUE,
      wedding_id UUID NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
      guest_id UUID NOT NULL REFERENCES guests(id),
      participation_id UUID NOT NULL REFERENCES wedding_participations(id),
      recorded_by UUID NOT NULL REFERENCES users(id),
      data JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE UNIQUE INDEX IF NOT EXISTS gift_records_active_envelope
      ON gift_records (wedding_id, ((data->>'envelopeNumber')))
      WHERE data->>'envelopeNumber' IS NOT NULL AND data->>'deletedAt' IS NULL;

    CREATE TABLE IF NOT EXISTS audit_logs (
      id UUID PRIMARY KEY,
      user_id UUID REFERENCES users(id),
      wedding_id UUID REFERENCES weddings(id),
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sync_operations (
      id UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idempotency_key TEXT NOT NULL,
      operation_id TEXT NOT NULL,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, idempotency_key),
      UNIQUE (user_id, operation_id)
    );

    CREATE TABLE IF NOT EXISTS backup_records (
      id UUID PRIMARY KEY,
      external_id TEXT NOT NULL UNIQUE,
      initiated_by UUID NOT NULL REFERENCES users(id),
      data JSONB NOT NULL,
      version INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS weddings_date_idx ON weddings ((data->>'weddingDate'));
    CREATE INDEX IF NOT EXISTS weddings_status_idx ON weddings ((data->>'status'));
    CREATE INDEX IF NOT EXISTS guests_phone_idx ON guests ((data->>'phone'));
    CREATE INDEX IF NOT EXISTS participation_wedding_idx ON wedding_participations (wedding_id);
    CREATE INDEX IF NOT EXISTS gift_records_wedding_received_idx ON gift_records (wedding_id, ((data->>'receivedAt')) DESC);
    CREATE INDEX IF NOT EXISTS audit_logs_wedding_created_idx ON audit_logs (wedding_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS sync_operations_updated_idx ON sync_operations (updated_at);
    CREATE INDEX IF NOT EXISTS backup_records_status_created_idx ON backup_records ((data->>'status'), created_at DESC);
  `,
  down: `
    DROP TABLE IF EXISTS backup_records;
    DROP TABLE IF EXISTS sync_operations;
    DROP TABLE IF EXISTS audit_logs;
    DROP TABLE IF EXISTS gift_records;
    DROP TABLE IF EXISTS wedding_participations;
    DROP TABLE IF EXISTS guests;
    DROP TABLE IF EXISTS weddings;
    DROP TABLE IF EXISTS refresh_tokens;
    DROP TABLE IF EXISTS users;
  `,
};
