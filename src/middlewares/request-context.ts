import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { SupportedLanguage } from '../types/http.js';

function selectLanguage(header: string | undefined): SupportedLanguage {
  for (const item of (header ?? '').split(',')) {
    const language = item.trim().split(';')[0]?.split('-')[0]?.toLowerCase();
    if (language === 'km' || language === 'zh' || language === 'en') return language;
  }
  return 'en';
}

export const requestContext: RequestHandler = (req, res, next) => {
  const supplied = req.header('x-request-id');
  const requestId = supplied && /^[\w.-]{1,100}$/.test(supplied) ? supplied : randomUUID();
  res.setHeader('X-Request-Id', requestId);
  (req as typeof req & { context: { requestId: string; language: SupportedLanguage } }).context = {
    requestId,
    language: selectLanguage(req.header('accept-language')),
  };
  res.locals.language = (req as typeof req & { context: { language: SupportedLanguage } }).context.language;
  next();
};
