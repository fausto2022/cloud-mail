import app from '../hono/hono';
import qqBotService from '../service/qq-bot-service';

app.get('/qq/getEmail/:token', async (c) => {
	const content = await qqBotService.getEmailContent(c, c.req.param());
	c.header('Cache-Control', 'no-store');
	return c.html(content)
});
