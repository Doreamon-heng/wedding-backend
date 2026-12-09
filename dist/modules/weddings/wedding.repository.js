import { Wedding } from './wedding.model.js';
export const weddingRepository = {
    list: (filter, page, limit) => Wedding.find(filter).sort({ weddingDate: 1 }).skip((page - 1) * limit).limit(limit),
    count: (filter) => Wedding.countDocuments(filter),
    findById: (id) => Wedding.findById(id),
};
//# sourceMappingURL=wedding.repository.js.map