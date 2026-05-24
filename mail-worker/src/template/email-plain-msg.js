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
	let template = `${email.subject || ''}`;

	if (msgFrom === 'only-name') {
		template += `

From: ${email.name || ''}`;
	}

	if (msgFrom === 'show') {
		template += `

From: ${email.name || ''} <${email.sendEmail || ''}>`;
	}

	if (msgTo === 'show' && msgFrom === 'hide') {
		template += `

To: ${email.toEmail || ''}`;
	} else if (msgTo === 'show') {
		template += `
To: ${email.toEmail || ''}`;
	}

	if (email.code) {
		template += `
Code: ${email.code}`;
	}

	const text = emailUtils.formatText(email.text) || emailUtils.htmlToText(email.content);

	if (msgText === 'show') {
		const prefix = `${template}

`;
		const maxTextLength = Math.max(0, PLAIN_MESSAGE_LIMIT - prefix.length);
		template += `

${truncateText(text, maxTextLength)}`;
	}

	if (viewUrl) {
		template += `

查看完整邮件：
${viewUrl}`;
	}

	return template;
}
