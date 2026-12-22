import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// 收件过滤规则（用户级）：condField from/subject 包含 condValue（不区分大小写）
// action: star 标星 / read 标已读 / forward 转发到 actionValue / spam 移入垃圾
export const filterRule = sqliteTable('filter_rule', {
	ruleId: integer('rule_id').primaryKey({ autoIncrement: true }),
	userId: integer('user_id').notNull(),
	condField: text('cond_field').default('from').notNull(),
	condValue: text('cond_value').default('').notNull(),
	action: text('action').default('star').notNull(),
	actionValue: text('action_value').default('').notNull(),
	enabled: integer('enabled').default(1).notNull(),
	hitCount: integer('hit_count').default(0).notNull(),
	createTime: text('create_time').default(sql`CURRENT_TIMESTAMP`).notNull()
});
export default filterRule
