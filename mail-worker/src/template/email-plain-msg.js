import emailUtils from '../utils/email-utils';

const PLAIN_MESSAGE_LIMIT = 1600;
const TRUNCATED_SUFFIX = '...';

function truncateText(text, maxLength) {
	if (!text || text.length <= maxLength) {
		return text || '';
	}

	if (maxLength <= TRUNCATED_SUFFIX.length) {
		return TRUNCATED_SUFFIX.slice(0, maxLength);
	}

	return text.slice(0, maxLength - TRUNCATED_SUFFIX.length) + TRUNCATED_SUFFIX;
}

export default function emailPlainMsgTemplate(email, msgTo, msgFrom, msgText, viewUrl) {
	const lines = [];
	const subject = email.subject || '未命名邮件';
	lines.push(`【${subject}】`);

	if (msgFrom === 'only-name') {
		lines.push(`发件人：${email.name || ''}`);
	}

	if (msgFrom === 'show') {
		lines.push(`发件人：${email.name || ''} <${email.sendEmail || ''}>`);
	}

	if (msgTo === 'show') {
		lines.push(`收件人：${email.toEmail || ''}`);
	}

	if (email.code) {
		lines.push(`验证码：${email.code}`);
	}

	const text = emailUtils.formatText(email.text) || emailUtils.htmlToText(email.content);

	if (msgText === 'show') {
		lines.push('正文：');
		const prefix = `${lines.join('\n')}\n`;
		const maxTextLength = Math.max(0, PLAIN_MESSAGE_LIMIT - prefix.length - 1);
		lines.push(truncateText(text, maxTextLength));
	}

	if (viewUrl) {
		lines.push('查看完整邮件：');
		lines.push(viewUrl);
	}

	return lines.join('\n');
}
