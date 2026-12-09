import { localizedNotification } from './messages.js';
export function sendSuccess(res, status, message, data, meta = null) {
    const language = res.locals.language;
    const body = { success: true, message: localizedNotification(message, language), data, meta };
    res.status(status).json(body);
}
//# sourceMappingURL=api-response.js.map