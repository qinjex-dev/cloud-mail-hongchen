import resendService from '../service/resend-service';
import app from '../hono/hono';
async function expectedSecret(c) {
	const bytes = new TextEncoder().encode('agg-webhook:' + c.env.jwt_secret);
	const digest = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}
app.post('/webhooks',async (c) => {
	const secret = c.req.query('secret');
	if (!secret || secret !== await expectedSecret(c)) {
		return c.text('unauthorized', 401);
	}
	try {
		const raw = await c.req.text();
		if (!raw || raw.trim() === '') {
			return c.text('success', 200);
		}
		let body;
		try {
			body = JSON.parse(raw);
		} catch {
			return c.text('success', 200);
		}
		if (!body || !body.data || typeof body.data !== 'object') {
			return c.text('success', 200);
		}
		await resendService.webhooks(c, body);
		return c.text('success', 200)
	} catch (e) {
		return  c.text(e.message, 500)
	}
})
