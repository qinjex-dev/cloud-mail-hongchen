import orm from '../entity/orm';
import filterRule from '../entity/filter-rule';
import email from '../entity/email';
import { star } from '../entity/star';
import { and, eq, inArray, sql } from 'drizzle-orm';
import BizError from '../error/biz-error';
import dayjs from 'dayjs';

// 收件过滤规则（用户级）。入站时在邮件入库后匹配执行，
// 任何失败只打日志，绝不影响收信（调用方也包了 try/catch）。
const ACTIONS = ['star', 'read', 'forward', 'spam'];
const FIELDS = ['from', 'subject'];

const filterRuleService = {

	async list(c, userId) {
		return await orm(c).select().from(filterRule)
			.where(eq(filterRule.userId, userId))
			.orderBy(sql`${filterRule.ruleId} DESC`)
			.all();
	},

	async add(c, params, userId) {
		const condField = FIELDS.includes(params?.condField) ? params.condField : 'from';
		const condValue = String(params?.condValue || '').trim().slice(0, 200);
		const action = ACTIONS.includes(params?.action) ? params.action : 'star';
		const actionValue = String(params?.actionValue || '').trim().slice(0, 200);
		if (!condValue) {
			throw new BizError('规则条件不能为空');
		}
		if (action === 'forward' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(actionValue)) {
			throw new BizError('转发目标邮箱格式不正确');
		}
		const row = await orm(c).insert(filterRule)
			.values({ userId, condField, condValue, action, actionValue })
			.returning().get();
		return row;
	},

	async remove(c, params, userId) {
		const ids = String(params?.ruleIds || '').split(',').map(Number)
			.filter(id => Number.isFinite(id) && id > 0);
		if (!ids.length) return { count: 0 };
		const owned = await orm(c).select({ ruleId: filterRule.ruleId }).from(filterRule)
			.where(and(eq(filterRule.userId, userId), inArray(filterRule.ruleId, ids))).all();
		if (!owned.length) return { count: 0 };
		await orm(c).delete(filterRule)
			.where(inArray(filterRule.ruleId, owned.map(r => r.ruleId))).run();
		return { count: owned.length };
	},

	// 入站应用：emailRow 为已入库邮件，account 为收件账号（转发发信要用）
	async apply(c, emailRow, account) {
		if (!emailRow?.userId || !emailRow?.emailId) return;
		const rules = await orm(c).select().from(filterRule)
			.where(and(eq(filterRule.userId, emailRow.userId), eq(filterRule.enabled, 1))).all();
		if (!rules.length) return;

		const from = String(emailRow.sendEmail || '').toLowerCase();
		const subject = String(emailRow.subject || '').toLowerCase();

		for (const rule of rules) {
			try {
				const needle = String(rule.condValue || '').toLowerCase();
				if (!needle) continue;
				const hit = rule.condField === 'subject'
					? subject.includes(needle)
					: from.includes(needle);
				if (!hit) continue;

				await this.execAction(c, rule, emailRow, account);
				await orm(c).update(filterRule)
					.set({ hitCount: sql`${filterRule.hitCount} + 1` })
					.where(eq(filterRule.ruleId, rule.ruleId)).run();
			} catch (e) {
				console.error('过滤规则执行失败：', rule.ruleId, e);
			}
		}
	},

	async execAction(c, rule, emailRow, account) {
		const { emailId, userId } = emailRow;
		if (rule.action === 'star') {
			const exist = await orm(c).select({ starId: star.starId }).from(star)
				.where(and(eq(star.userId, userId), eq(star.emailId, emailId))).get();
			if (!exist) {
				await orm(c).insert(star).values({ userId, emailId }).run();
			}
		} else if (rule.action === 'read') {
			await orm(c).update(email).set({ unread: 1 })
				.where(and(eq(email.emailId, emailId), eq(email.userId, userId))).run();
		} else if (rule.action === 'spam') {
			await orm(c).update(email)
				.set({ spam: 1, spamTime: dayjs().format('YYYY-MM-DD HH:mm:ss') })
				.where(and(eq(email.emailId, emailId), eq(email.userId, userId))).run();
		} else if (rule.action === 'forward') {
			const target = String(rule.actionValue || '').trim();
			// 防转发环：目标就是收件地址本身则跳过
			if (!target || target.toLowerCase() === String(emailRow.toEmail || '').toLowerCase()) return;
			if (!account?.accountId) return;
			// 动态 import 避免与 email-service 循环依赖
			const { default: emailService } = await import('./email-service');
			await emailService.send(c, {
				accountId: account.accountId,
				receiveEmail: [target],
				subject: `Fwd: ${emailRow.subject || ''}`,
				text: emailRow.text || '',
				content: emailRow.content || ''
			}, userId);
		}
	}
};

export default filterRuleService;
