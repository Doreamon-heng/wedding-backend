export const openApiDocument = {
    openapi: '3.0.3',
    info: {
        title: 'Wedding Gift Record API',
        version: '1.0.0',
        description: 'Versioned API for wedding gift management. Wedding Owners are event stakeholders, not system roles. Optional owner accounts are least-privileged staff accounts scoped to the wedding created during registration.',
    },
    servers: [{ url: '/api/v1' }],
    paths: {
        '/health/': {
            get: {
                summary: 'Check API and MongoDB health',
                responses: {
                    '200': { description: 'Service is healthy' },
                    '503': { description: 'Database is unavailable' },
                },
            },
        },
        '/auth/login': {
            post: {
                summary: 'Authenticate a user',
                responses: {
                    '200': {
                        description: 'Authenticated with access and refresh tokens',
                    },
                    '401': { description: 'Invalid credentials' },
                },
            },
        },
        '/auth/register-wedding-owner': {
            post: {
                summary: 'Self-register a wedding-scoped owner account and wedding',
                responses: {
                    '201': {
                        description: 'Account, wedding and authentication tokens created',
                    },
                    '409': { description: 'Email is already registered' },
                    '429': { description: 'Registration rate limit reached' },
                },
            },
        },
        '/auth/refresh': {
            post: {
                summary: 'Rotate refresh token',
                responses: {
                    '200': { description: 'Tokens rotated' },
                    '401': { description: 'Refresh token invalid or reused' },
                },
            },
        },
        '/auth/forgot-password': {
            post: {
                summary: 'Request password reset email',
                responses: { '202': { description: 'Generic reset response' } },
            },
        },
        '/auth/reset-password': {
            post: {
                summary: 'Set password with reset token',
                responses: {
                    '200': { description: 'Password reset' },
                    '400': { description: 'Token invalid or expired' },
                },
            },
        },
        '/auth/me': {
            get: {
                summary: 'Get current account',
                security: [{ bearerAuth: [] }],
                responses: { '200': { description: 'Current profile' } },
            },
        },
        '/users': {
            get: {
                summary: 'List users (admin)',
                security: [{ bearerAuth: [] }],
                responses: { '200': { description: 'User page' } },
            },
            post: {
                summary: 'Create user (admin)',
                security: [{ bearerAuth: [] }],
                responses: { '201': { description: 'User created' } },
            },
        },
        '/weddings': {
            get: {
                summary: 'List authorized weddings',
                security: [{ bearerAuth: [] }],
                responses: { '200': { description: 'Wedding page' } },
            },
            post: {
                summary: 'Create wedding',
                security: [{ bearerAuth: [] }],
                responses: { '201': { description: 'Wedding created' } },
            },
        },
        '/weddings/{id}/owners': {
            patch: {
                summary: 'Update Groom and Bride owner profiles (admin only)',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Wedding owner profiles updated' },
                    '403': { description: 'Admin access required' },
                    '409': { description: 'Wedding version conflict' },
                },
            },
            delete: {
                summary: 'Archive owner profiles without deleting them (admin only)',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Owner profiles archived' },
                    '403': { description: 'Admin access required' },
                },
            },
        },
        '/weddings/{id}/owners/restore': {
            post: {
                summary: 'Restore archived owner profiles (admin only)',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Owner profiles restored' },
                    '403': { description: 'Admin access required' },
                },
            },
        },
        '/weddings/{id}/statistics': {
            get: {
                summary: 'View wedding guest and gift statistics',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Wedding statistics and financial totals' },
                },
            },
        },
        '/weddings/{weddingId}/guests': {
            get: {
                summary: 'List wedding guests',
                security: [{ bearerAuth: [] }],
                responses: { '200': { description: 'Guest page' } },
            },
            post: {
                summary: 'Register guest participation',
                security: [{ bearerAuth: [] }],
                responses: { '201': { description: 'Guest registered' } },
            },
        },
        '/weddings/{weddingId}/gifts': {
            get: {
                summary: 'List wedding gifts',
                security: [{ bearerAuth: [] }],
                responses: { '200': { description: 'Gift page' } },
            },
            post: {
                summary: 'Record a gift',
                security: [{ bearerAuth: [] }],
                responses: {
                    '201': { description: 'Gift recorded' },
                    '409': { description: 'Envelope number already used' },
                },
            },
        },
        '/weddings/{weddingId}/reports/summary': {
            get: {
                summary: 'Get currency separated financial totals',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': {
                        description: 'Financial summary; USD and KHR remain separate',
                    },
                },
            },
        },
        '/weddings/{weddingId}/reports/daily': {
            get: {
                summary: 'Daily cash and physical gift totals',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Daily summary with separate currencies' },
                },
            },
        },
        '/weddings/{weddingId}/reports/monthly': {
            get: {
                summary: 'Monthly cash and physical gift totals',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Monthly summary with separate currencies' },
                },
            },
        },
        '/sync/push': {
            post: {
                summary: 'Push idempotent offline operations',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': {
                        description: 'Accepted, rejected, and conflicting operations',
                    },
                },
            },
        },
        '/sync/pull': {
            get: {
                summary: 'Pull incremental changes',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Page of server changes and cursor' },
                },
            },
        },
        '/sync/status': {
            get: {
                summary: 'Get sync status',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Pending conflict and rejection counts' },
                },
            },
        },
        '/sync/resolve-conflict': {
            post: {
                summary: 'Resolve a sync conflict explicitly',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'Conflict resolved' },
                    '409': { description: 'Server changed during resolution' },
                },
            },
        },
        '/backups': {
            get: {
                summary: 'List cloud backup metadata (admin)',
                security: [{ bearerAuth: [] }],
                responses: { '200': { description: 'Backup history' } },
            },
        },
    },
    components: {
        securitySchemes: {
            bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        },
    },
};
//# sourceMappingURL=openapi.js.map