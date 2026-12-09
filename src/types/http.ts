import type { Request } from 'express';

export type SupportedLanguage = 'en' | 'km' | 'zh';

export interface AuthenticatedUser {
  id: string;
  role: 'admin' | 'manager' | 'accountant' | 'staff';
  accountType: 'system' | 'weddingOwner';
  weddingIds: string[];
  permissions: string[];
}

export interface RequestContext {
  requestId: string;
  language: SupportedLanguage;
}

export type ApiRequest = Request & { context?: RequestContext; user?: AuthenticatedUser };
