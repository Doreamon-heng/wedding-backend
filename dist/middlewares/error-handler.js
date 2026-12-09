import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { localizedMessage } from '../utils/messages.js';
export class AppError extends Error {
    statusCode;
    errors;
    constructor(statusCode, message, errors = []) {
        super(message);
        this.statusCode = statusCode;
        this.errors = errors;
        this.name = 'AppError';
    }
}
export const notFoundHandler = (req, _res, next) => {
    next(new AppError(404, `Route ${req.method} ${req.path} not found`));
};
export const errorHandler = (error, req, res, _next) => {
    const requestId = req.context?.requestId;
    const language = req.context?.language;
    if (error instanceof ZodError) {
        res.status(400).json({ success: false, message: localizedMessage(language, 'validation'), errors: error.issues.map((issue) => ({ path: issue.path.join('.'), message: localizedMessage(language, 'validation') })), data: null });
        return;
    }
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        res.status(409).json({ success: false, message: localizedMessage(language, 'conflict'), errors: [], data: null });
        return;
    }
    if (typeof error === 'object' && error !== null && 'name' in error && error.name === 'CastError') {
        res.status(400).json({ success: false, message: localizedMessage(language, 'badRequest'), errors: [], data: null });
        return;
    }
    if (typeof error === 'object' && error !== null && 'name' in error && error.name === 'ValidationError') {
        res.status(400).json({ success: false, message: localizedMessage(language, 'validation'), errors: [], data: null });
        return;
    }
    const appError = error instanceof AppError ? error : new AppError(500, 'Internal server error');
    if (appError.statusCode >= 500)
        logger.error({ err: error, requestId }, 'Request failed');
    const key = appError.statusCode === 401 ? 'unauthorized' : appError.statusCode === 403 ? 'forbidden' : appError.statusCode === 404 ? 'notFound' : appError.statusCode === 409 ? 'conflict' : appError.statusCode === 422 ? 'validation' : appError.statusCode === 503 ? 'unavailable' : appError.statusCode >= 500 ? 'server' : 'badRequest';
    res.status(appError.statusCode).json({ success: false, message: localizedMessage(language, key), errors: appError.errors, data: null });
};
//# sourceMappingURL=error-handler.js.map