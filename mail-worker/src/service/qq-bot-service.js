import settingService from './setting-service';
import KvConst from '../const/kv-const';
import emailPlainMsgTemplate from '../template/email-plain-msg';
import emailViewService from './email-view-service';

const QQ_API_BASE_URL = 'https://api.sgroup.qq.com';
const QQ_TOKEN_URL = 'https://bots.qq.com/app/getAppAccessToken';
const QQ_TOKEN_CACHE_TTL_OFFSET = 60;

const qqBotService = {

	async getEmailContent(c, params) {
		return await emailViewService.getEmailContent(c, params)
	},

	async getAccessToken(c, appId, appSecret) {
		try {
			const cacheKey = `${KvConst.QQ_BOT_ACCESS_TOKEN}${appId}`;
			const cacheToken = await c.env.kv.get(cacheKey);

			if (cacheToken) {
				return cacheToken;
			}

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
				console.error(`获取 QQ 机器人 access_token 失败 status: ${res.status} response: ${JSON.stringify(data)}`);
				return '';
			}

			const expiresIn = Number(data.expires_in || 7200);
			await c.env.kv.put(cacheKey, accessToken, {
				expirationTtl: Math.max(60, expiresIn - QQ_TOKEN_CACHE_TTL_OFFSET)
			});

			return accessToken;
		} catch (e) {
			console.error(`获取 QQ 机器人 access_token 异常:`, e.message);
			return '';
		}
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
		return await this.sendMessage(c, `Cloud Mail QQ 机器人测试通知

如果你收到这条消息，说明 AppID、AppSecret 和用户 OpenID 配置可用。`, '测试通知', { qqBotAppId, qqBotSecret, qqBotTargetId });
	},

	async sendMessage(c, content, context, config) {
		const { qqBotAppId, qqBotSecret, qqBotTargetId } = config;

		if (!qqBotAppId || !qqBotSecret || !qqBotTargetId) {
			console.error('QQ 机器人配置不完整，跳过推送');
			return false;
		}

		const accessToken = await this.getAccessToken(c, qqBotAppId, qqBotSecret);
		if (!accessToken) {
			return false;
		}

		const url = `${QQ_API_BASE_URL}/v2/users/${qqBotTargetId.trim()}/messages`;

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
				console.error(message);
				return false;
			}
			return true;
		} catch (e) {
			console.error(`转发 QQ 机器人失败:`, e.message);
			return false;
		}
	}

}

export default qqBotService
