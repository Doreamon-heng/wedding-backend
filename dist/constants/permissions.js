export const roles = ['admin', 'manager', 'accountant', 'staff'];
export const permissions = {
    admin: ['*'],
    manager: [
        'weddings:read',
        'weddings:write',
        'guests:read',
        'guests:write',
        'gifts:read',
        'gifts:write',
        'reports:read',
    ],
    accountant: [
        'weddings:read',
        'guests:read',
        'gifts:read',
        'gifts:verify',
        'reports:read',
    ],
    staff: [
        'weddings:read',
        'guests:read',
        'guests:write',
        'gifts:read',
        'gifts:write',
    ],
};
//# sourceMappingURL=permissions.js.map