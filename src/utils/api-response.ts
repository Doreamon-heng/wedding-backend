import type { Response } from 'express';
import { localizedNotification } from './messages.js';
import type { SupportedLanguage } from '../types/http.js';

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
  meta: Record<string, unknown> | null;
}

export function sendSuccess<T>(res: Response, status: number, message: string, data: T, meta: Record<string, unknown> | null = null): void {
  const language = res.locals.language as SupportedLanguage | undefined;
  const body: ApiSuccess<T> = { success: true, message: localizedNotification(message, language), data, meta };
  res.status(status).json(body);
}
