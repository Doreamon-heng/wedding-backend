import { createGiftSchema, updateGiftSchema } from '../src/modules/gifts/gifts.validation.js';
import { pushSchema } from '../src/modules/sync/sync.validation.js';
import { GiftRecord } from '../src/modules/gifts/gift-record.model.js';

const params = { weddingId: '507f1f77bcf86cd799439011' };
const guestId = '507f1f77bcf86cd799439012';
const recordId = '2e1ad498-8a13-4b4e-8f74-9108bbcc33aa';

describe('gift record invariants', () => {
  it('requires positive cash amount and explicit currency', () => {
    const base = { recordId, guestId, giftType: 'cash', familySide: 'bride', receivedAt: '2026-12-09T10:00:00.000Z' };
    expect(createGiftSchema.safeParse({ params, body: { ...base, amount: '0', currency: 'USD' } }).success).toBe(false);
    expect(createGiftSchema.safeParse({ params, body: { ...base, amount: '25.50', currency: 'USD' } }).success).toBe(true);
    expect(createGiftSchema.safeParse({ params, body: { ...base, amount: '25.50' } }).success).toBe(false);
  });

  it('requires a description for physical gifts', () => {
    const base = { recordId, guestId, giftType: 'physical', familySide: 'groom', receivedAt: '2026-12-09T10:00:00.000Z' };
    expect(createGiftSchema.safeParse({ params, body: base }).success).toBe(false);
    expect(createGiftSchema.safeParse({ params, body: { ...base, description: 'Silver bowl' } }).success).toBe(true);
  });

  it('requires a base version for changes and sync updates', () => {
    expect(updateGiftSchema.safeParse({ params: { ...params, recordId }, body: { notes: 'Corrected' } }).success).toBe(false);
    const operation = { operationId: recordId, idempotencyKey: 'offline-op-key-00000001', module: 'gifts', action: 'update', recordId, weddingId: params.weddingId, payload: { notes: 'Corrected' } };
    expect(pushSchema.safeParse({ body: { operations: [operation] } }).success).toBe(false);
    expect(pushSchema.safeParse({ body: { operations: [{ ...operation, baseVersion: 1 }] } }).success).toBe(true);
  });

  it('enforces a partial unique index for active wedding envelope numbers', () => {
    const envelopeIndex = GiftRecord.schema.indexes().find(([keys]) => keys.weddingId === 1 && keys.envelopeNumber === 1);
    expect(envelopeIndex?.[1]).toMatchObject({ unique: true, partialFilterExpression: { envelopeNumber: { $type: 'string' }, deletedAt: null } });
  });
});
