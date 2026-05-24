import settingService from './setting-service';
import KvConst from '../const/kv-const';
import emailPlainMsgTemplate from '../template/email-plain-msg';
import emailViewService from './email-view-service';

const QQ_API_BASE_URL = 'https://api.sgroup.qq.com';
const QQ_TOKEN_URL = 'https://bots.qq.com/app/getAppAccessToken';
const QQ_TOKEN_CACHE_TTL_OFFSET = 60;
const QQ_LOG_LIMIT = 50;

const qqBotService = {

	async getEmailContent(c, params) {
		return await emailViewService.getEmailContent(c, params)
	},

	async getAccessToken(c, appId, appSecret) {
		const cacheKey = `${KvConst.QQ_BOT_ACCESS_TOKEN}${appId}`;
		const cacheToken = await c.env.kv.get(cacheKey);

		if (cacheToken) {
			await this.addLog(c, 'info', '使用缓存的 QQ 机器人 access_token');
			return cacheToken;
		}

		await this.addLog(c, 'info', '开始获取 QQ 机器人 access_token');
		const res = await fetch(QQ_TOKEN_URL, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				appId,
				clientSecret: appSecret
			})
		});

		const data = await res.json();
		const accessToken = data.access_token || data.accessToken;

		if (!res.ok || !accessToken) {
			const message = `获取 QQ 机器人 access_token 失败 status: ${res.status} response: ${JSON.stringify(data)}`;
			await this.addLog(c, 'error', message);
			console.error(message);
			return '';
		}

		const expiresIn = Number(data.expires_in || 7200);
		await c.env.kv.put(cacheKey, accessToken, {
			expirationTtl: Math.max(60, expiresIn - QQ_TOKEN_CACHE_TTL_OFFSET)
		});
		await this.addLog(c, 'success', 'QQ 机器人 access_token 获取成功');

		return accessToken;
	},

	async sendEmailToBot(c, email) {
		const {
			qqBotAppId,
			qqBotSecret,
			qqBotTargetId,
			tgMsgTo,
			tgMsgFrom,
			tgMsgText
		} = await settingService.query(c);

		const viewUrl = await emailViewService.generateEmailViewUrl(c, email, '/api/qq/getEmail');
		const content = emailPlainMsgTemplate(email, tgMsgTo, tgMsgFrom, tgMsgText, viewUrl);
		await this.sendMessage(c, content, `邮件ID: ${email.emailId}`, { qqBotAppId, qqBotSecret, qqBotTargetId });
	},

	async sendTest(c) {
		const { qqBotAppId, qqBotSecret, qqBotTargetId } = await settingService.query(c);
		await this.sendMessage(c, `Cloud Mail QQ 机器人测试通知

如果你收到这条消息，说明 AppID、AppSecret 和用户 OpenID 配置可用。`, '测试通知', { qqBotAppId, qqBotSecret, qqBotTargetId });
	},

	async sendMessage(c, content, context, config) {
		const { qqBotAppId, qqBotSecret, qqBotTargetId } = config;

		if (!qqBotAppId || !qqBotSecret || !qqBotTargetId) {
			await this.addLog(c, 'warn', 'QQ 机器人配置不完整，跳过推送');
			return;
		}

		const accessToken = await this.getAccessToken(c, qqBotAppId, qqBotSecret);
		if (!accessToken) {
			return;
		}

		const url = `${QQ_API_BASE_URL}/v2/users/${qqBotTargetId.trim()}/messages`;
		await this.addLog(c, 'info', `开始发送 QQ 机器人通知，${context}`);

		try {
			const res = await fetch(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					Authorization: `QQBot ${accessToken}`
				},
				body: JSON.stringify({
					content,
					msg_type: 0,
					msg_seq: Date.now() % 1000000
				})
			});

			if (!res.ok) {
				const message = `转发 QQ 机器人失败 status: ${res.status} response: ${await res.text()}`;
				await this.addLog(c, 'error', message);
				console.error(message);
			} else {
				const text = await res.text();
				await this.addLog(c, 'success', `QQ 机器人通知发送成功 response: ${text}`);
			}
		} catch (e) {
			await this.addLog(c, 'error', `转发 QQ 机器人失败: ${e.message}`);
			console.error(`转发 QQ 机器人失败:`, e.message);
		}
	},

	async addLog(c, level, message) {
		const logList = await this.getLog(c);
		logList.unshift({
			level,
			message,
			createTime: new Date().toISOString()
		});
		await c.env.kv.put(KvConst.QQ_BOT_LOG, JSON.stringify(logList.slice(0, QQ_LOG_LIMIT)));
	},

	async getLog(c) {
		return await c.env.kv.get(KvConst.QQ_BOT_LOG, { type: 'json' }) || [];
	}

}

export default qqBotService
