export function requestParam(req, name) {
    const value = req.params[name];
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}
//# sourceMappingURL=request-param.js.map