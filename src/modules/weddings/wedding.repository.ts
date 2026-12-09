import { Wedding } from './wedding.model.js';
export const weddingRepository = {
  list: (filter: Record<string, unknown>, page: number, limit: number) => Wedding.find(filter).sort({ weddingDate: 1 }).skip((page - 1) * limit).limit(limit),
  count: (filter: Record<string, unknown>) => Wedding.countDocuments(filter),
  findById: (id: string) => Wedding.findById(id),
};
