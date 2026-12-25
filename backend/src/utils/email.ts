import config from '../config';

export interface EmailMessage {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
}

/** In-memory outbox used only by tests (EMAIL_TRANSPORT=mock, never in production). */
const mockOutbox: EmailMessage[] = [];

export function getMockOutbox(): EmailMessage[] {
  return mockOutbox;
}

export function clearMockOutbox(): void {
  mockOutbox.length = 0;
}

/**
 * Sends transactional email through Brevo's REST API (v3).
 * The API key is read from the environment and never logged.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  if (config.emailTransport === 'mock') {
    mockOutbox.push(message);
    return;
  }

  if (!config.brevoApiKey) {
    throw new Error('BREVO_API_KEY is not configured');
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': config.brevoApiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: {
        name: config.brevoSenderName,
        email: config.brevoSenderEmail,
      },
      to: [{ email: message.to, ...(message.toName ? { name: message.toName } : {}) }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(`Brevo email rejected (${response.status}): ${body?.message ?? 'unknown error'}`);
  }
}
