import http from '@/axios/index.js';

// 收件过滤规则（用户级）
export function filterRuleList() {
    return http.get('/filterRule/list')
}

export function filterRuleAdd(data) {
    return http.post('/filterRule/add', data)
}

export function filterRuleDelete(ruleIds) {
    const ids = Array.isArray(ruleIds) ? ruleIds.join(',') : String(ruleIds)
    return http.post('/filterRule/delete', {ruleIds: ids})
}
