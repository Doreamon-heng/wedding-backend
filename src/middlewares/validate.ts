
import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

export const validate = (schema: ZodType): RequestHandler => {
  return (req, _res, next) => {
    const parsed = schema.safeParse({
      body: req.body,
      params: req.params,
      query: req.query,
    });

    if (!parsed.success) {
      return next(parsed.error);
    }

    if (
      parsed.data &&
      typeof parsed.data === 'object' &&
      'body' in parsed.data
    ) {
      req.body = parsed.data.body;
    }

    next();
  };
};
