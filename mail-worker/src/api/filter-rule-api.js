import app from '../hono/hono';
import filterRuleService from '../service/filter-rule-service';
import result from '../model/result';
import userContext from '../security/user-context';

// 收件过滤规则（用户级）：仅要求登录 + userId 归属校验，与垃圾规则接口一致。

app.get('/filterRule/list', async (c) => {
	return c.json(result.ok(await filterRuleService.list(c, userContext.getUserId(c))));
});

app.post('/filterRule/add', async (c) => {
	return c.json(result.ok(await filterRuleService.add(c, await c.req.json(), userContext.getUserId(c))));
});

app.post('/filterRule/delete', async (c) => {
	return c.json(result.ok(await filterRuleService.remove(c, await c.req.json(), userContext.getUserId(c))));
});
