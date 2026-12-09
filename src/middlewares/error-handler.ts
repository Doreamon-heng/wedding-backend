
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { localizedMessage } from '../utils/messages.js';
import type { ApiRequest } from '../types/http.js';

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly errors: unknown[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    new AppError(
      404,
      `Route ${req.method} ${req.path} not found`,
    ),
  );
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  _next,
) => {
  const requestId = (
    req as typeof req & {
      context?: { requestId?: string };
    }
  ).context?.requestId;

  const language = (req as ApiRequest).context?.language;

  // Zod validation errors
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      })),
      data: null,
    });

    return;
  }

  // Duplicate key errors
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  ) {
    res.status(409).json({
      success: false,
      message: localizedMessage(language, 'conflict'),
      errors: [],
      data: null,
    });

    return;
  }

  // Mongoose CastError
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'CastError'
  ) {
    res.status(400).json({
      success: false,
      message: localizedMessage(language, 'badRequest'),
      errors: [],
      data: null,
    });

    return;
  }

  // Mongoose ValidationError
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'ValidationError'
  ) {
    res.status(400).json({
      success: false,
      message: localizedMessage(language, 'validation'),
      errors: [],
      data: null,
    });

    return;
  }

  // Application errors
  const appError =
    error instanceof AppError
      ? error
      : new AppError(500, 'Internal server error');

  // Log server errors
  if (appError.statusCode >= 500) {
    logger.error(
      {
        err: error,
        requestId,
        method: req.method,
        path: req.path,
      },
      'Request failed',
    );
  } else {
    logger.warn(
      {
        message:
          error instanceof Error
            ? error.message
            : String(error),
        statusCode: appError.statusCode,
        requestId,
        method: req.method,
        path: req.path,
      },
      'Request rejected',
    );
  }

  const key =
    appError.statusCode === 401
      ? 'unauthorized'
      : appError.statusCode === 403
        ? 'forbidden'
        : appError.statusCode === 404
          ? 'notFound'
          : appError.statusCode === 409
            ? 'conflict'
            : appError.statusCode === 422
              ? 'validation'
              : appError.statusCode === 503
                ? 'unavailable'
                : appError.statusCode >= 500
                  ? 'server'
                  : 'badRequest';

  res.status(appError.statusCode).json({
    success: false,
    message: localizedMessage(language, key),
    errors: appError.errors,
    data: null,
  });
};
