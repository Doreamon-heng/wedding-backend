const messages = {
    en: {
        validation: 'Validation failed',
        badRequest: 'Invalid request',
        unauthorized: 'Authentication required',
        forbidden: 'Insufficient permissions',
        notFound: 'Resource not found',
        conflict: 'The record changed or conflicts with an existing record',
        unavailable: 'Service temporarily unavailable',
        server: 'Internal server error',
        rateLimited: 'Too many requests; try again later',
    },
    km: {
        validation: 'សំណើមិនត្រឹមត្រូវ សូមពិនិត្យព័ត៌មានដែលបានបញ្ចូល',
        badRequest: 'សំណើមិនត្រឹមត្រូវ',
        unauthorized: 'សូមចូលគណនីជាមុន',
        forbidden: 'អ្នកមិនមានសិទ្ធិគ្រប់គ្រាន់ទេ',
        notFound: 'រកមិនឃើញទិន្នន័យទេ',
        conflict: 'ទិន្នន័យបានផ្លាស់ប្តូរ ឬមានទិន្នន័យស្ទួន',
        unavailable: 'សេវាកម្មមិនអាចប្រើបានបណ្តោះអាសន្ន',
        server: 'មានបញ្ហាម៉ាស៊ីនមេ',
        rateLimited: 'សំណើច្រើនពេក សូមព្យាយាមម្តងទៀតពេលក្រោយ',
    },
    zh: {
        validation: '请求验证失败，请检查输入内容',
        badRequest: '请求无效',
        unauthorized: '请先登录',
        forbidden: '权限不足',
        notFound: '未找到记录',
        conflict: '记录已更改或与现有记录冲突',
        unavailable: '服务暂时不可用',
        server: '服务器内部错误',
        rateLimited: '请求过多，请稍后重试',
    },
};
export function localizedMessage(language, key) {
    return (messages[language ?? 'en'][key] ?? messages.en[key] ?? messages.en.server);
}
const notifications = {
    'Login successful': {
        en: 'Login successful',
        km: 'បានចូលគណនីដោយជោគជ័យ',
        zh: '登录成功',
    },
    'Token refreshed': {
        en: 'Token refreshed',
        km: 'បានបន្តសម័យចូលគណនី',
        zh: '令牌已刷新',
    },
    'Logout successful': {
        en: 'Logout successful',
        km: 'បានចាកចេញដោយជោគជ័យ',
        zh: '退出成功',
    },
    'Password changed': {
        en: 'Password changed',
        km: 'បានប្តូរពាក្យសម្ងាត់',
        zh: '密码已更改',
    },
    'Password reset successful': {
        en: 'Password reset successful',
        km: 'បានកំណត់ពាក្យសម្ងាត់ឡើងវិញ',
        zh: '密码重置成功',
    },
    'User created': {
        en: 'User created',
        km: 'បានបង្កើតអ្នកប្រើប្រាស់',
        zh: '用户已创建',
    },
    'User updated': {
        en: 'User updated',
        km: 'បានកែប្រែអ្នកប្រើប្រាស់',
        zh: '用户已更新',
    },
    'User activated': {
        en: 'User activated',
        km: 'បានបើកដំណើរការអ្នកប្រើប្រាស់',
        zh: '用户已启用',
    },
    'User suspended': {
        en: 'User suspended',
        km: 'បានផ្អាកអ្នកប្រើប្រាស់',
        zh: '用户已停用',
    },
    'Wedding created': {
        en: 'Wedding created',
        km: 'បានបង្កើតកម្មវិធីមង្គលការ',
        zh: '婚礼已创建',
    },
    'Wedding updated': {
        en: 'Wedding updated',
        km: 'បានកែប្រែកម្មវិធីមង្គលការ',
        zh: '婚礼已更新',
    },
    'Wedding archived': {
        en: 'Wedding archived',
        km: 'បានរក្សាទុកកម្មវិធីមង្គលការ',
        zh: '婚礼已归档',
    },
    'Guest created': {
        en: 'Guest created',
        km: 'បានបង្កើតព័ត៌មានភ្ញៀវ',
        zh: '宾客已创建',
    },
    'Guest updated': {
        en: 'Guest updated',
        km: 'បានកែប្រែព័ត៌មានភ្ញៀវ',
        zh: '宾客已更新',
    },
    'Guest archived': {
        en: 'Guest archived',
        km: 'បានរក្សាទុកព័ត៌មានភ្ញៀវ',
        zh: '宾客已归档',
    },
    'Guest added to wedding': {
        en: 'Guest added to wedding',
        km: 'បានបន្ថែមភ្ញៀវទៅកម្មវិធីមង្គលការ',
        zh: '宾客已加入婚礼',
    },
    'Gift record created': {
        en: 'Gift record created',
        km: 'បានកត់ត្រាអំណោយ',
        zh: '礼物记录已创建',
    },
    'Gift record updated': {
        en: 'Gift record updated',
        km: 'បានកែប្រែកំណត់ត្រាអំណោយ',
        zh: '礼物记录已更新',
    },
    'Gift record deleted': {
        en: 'Gift record deleted',
        km: 'បានលុបកំណត់ត្រាអំណោយ',
        zh: '礼物记录已删除',
    },
    'Gift record restored': {
        en: 'Gift record restored',
        km: 'បានស្ដារកំណត់ត្រាអំណោយ',
        zh: '礼物记录已恢复',
    },
    'Gift record verified': {
        en: 'Gift record verified',
        km: 'បានផ្ទៀងផ្ទាត់កំណត់ត្រាអំណោយ',
        zh: '礼物记录已核实',
    },
    'Synchronization push processed': {
        en: 'Synchronization push processed',
        km: 'បានដំណើរការទិន្នន័យធ្វើសមកាលកម្ម',
        zh: '同步推送已处理',
    },
    'Synchronization changes retrieved': {
        en: 'Synchronization changes retrieved',
        km: 'បានទាញយកការផ្លាស់ប្តូរសមកាលកម្ម',
        zh: '已获取同步更改',
    },
    'Synchronization conflict resolved': {
        en: 'Synchronization conflict resolved',
        km: 'បានដោះស្រាយទំនាស់សមកាលកម្ម',
        zh: '同步冲突已解决',
    },
    'Backup metadata registered': {
        en: 'Backup metadata registered',
        km: 'បានកត់ត្រាព័ត៌មានបម្រុងទុក',
        zh: '备份信息已登记',
    },
    'Restore request queued for backup provider': {
        en: 'Restore request queued for backup provider',
        km: 'បានដាក់សំណើស្ដារទិន្នន័យក្នុងជួរ',
        zh: '恢复请求已排入队列',
    },
};
export function localizedNotification(message, language) {
    return notifications[message]?.[language ?? 'en'] ?? message;
}
//# sourceMappingURL=messages.js.map