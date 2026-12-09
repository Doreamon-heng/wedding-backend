import { randomUUID } from 'node:crypto';
function selectLanguage(header) {
    for (const item of (header ?? '').split(',')) {
        const language = item.trim().split(';')[0]?.split('-')[0]?.toLowerCase();
        if (language === 'km' || language === 'zh' || language === 'en')
            return language;
    }
    return 'en';
}
export const requestContext = (req, res, next) => {
    const supplied = req.header('x-request-id');
    const requestId = supplied && /^[\w.-]{1,100}$/.test(supplied) ? supplied : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    req.context = {
        requestId,
        language: selectLanguage(req.header('accept-language')),
    };
    res.locals.language = req.context.language;
    next();
};
//# sourceMappingURL=request-context.js.map