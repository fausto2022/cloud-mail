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

		if (!res.ok || !data.access_token) {
			console.error(`获取 QQ 机器人 access_token 失败 status: ${res.status} response: ${JSON.stringify(data)}`);
			return '';
		}

		const expiresIn = Number(data.expires_in || 7200);
		await c.env.kv.put(cacheKey, data.access_token, {
			expirationTtl: Math.max(60, expiresIn - QQ_TOKEN_CACHE_TTL_OFFSET)
		});

		return data.access_token;
	},

	async sendEmailToBot(c, email) {
		const {
			qqBotAppId,
			qqBotSecret,
			qqBotTargetType,
			qqBotTargetId,
			tgMsgTo,
			tgMsgFrom,
			tgMsgText
		} = await settingService.query(c);

		if (!qqBotAppId || !qqBotSecret || !qqBotTargetId) {
			return;
		}

		const accessToken = await this.getAccessToken(c, qqBotAppId, qqBotSecret);
		if (!accessToken) {
			return;
		}

		const viewUrl = await emailViewService.generateEmailViewUrl(c, email, '/api/qq/getEmail');
		const content = emailPlainMsgTemplate(email, tgMsgTo, tgMsgFrom, tgMsgText, viewUrl);
		const targetIds = qqBotTargetId.split(',').map(item => item.trim()).filter(Boolean);

		await Promise.all(targetIds.map(async targetId => {
			const url = this.getMessageUrl(qqBotTargetType, targetId);

			if (!url) {
				console.error(`不支持的 QQ 机器人目标类型: ${qqBotTargetType}`);
				return;
			}

			try {
				const res = await fetch(url, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						Authorization: `QQBot ${accessToken}`,
						'X-Union-Appid': qqBotAppId
					},
					body: JSON.stringify({
						content,
						msg_type: 0,
						msg_seq: Date.now()
					})
				});

				if (!res.ok) {
					console.error(`转发 QQ 机器人失败 status: ${res.status} response: ${await res.text()}`);
				}
			} catch (e) {
				console.error(`转发 QQ 机器人失败:`, e.message);
			}
		}));
	},

	getMessageUrl(targetType, targetId) {
		if (targetType === 'user') {
			return `${QQ_API_BASE_URL}/v2/users/${targetId}/messages`;
		}

		if (targetType === 'group') {
			return `${QQ_API_BASE_URL}/v2/groups/${targetId}/messages`;
		}

		return '';
	}

}

export default qqBotService
