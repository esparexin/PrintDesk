import type { Msg91Env } from './env.js';
import {
  AppError,
  createRateLimitedError,
  createServiceUnavailableError,
  createValidationError,
} from './errors.js';

const MSG91_EMAIL_SEND_URL = 'https://control.msg91.com/api/v5/email/send' as const;

export interface SendTemplateEmailInput {
  toEmail: string;
  toName?: string;
  variables: Record<string, string>;
  templateId?: string;
}

export interface SendTemplateEmailResult {
  accepted: true;
  messageId: string | null;
}

export function createMsg91EmailClient(env: Msg91Env, fetchImpl: typeof fetch = fetch) {
  async function sendTemplateEmail(
    input: SendTemplateEmailInput,
  ): Promise<SendTemplateEmailResult> {
    if (!input.toEmail.includes('@')) {
      throw createValidationError('Recipient email address is invalid');
    }

    const payload = {
      recipients: [
        {
          to: [
            {
              email: input.toEmail,
              name: input.toName ?? input.toEmail,
            },
          ],
          variables: input.variables,
        },
      ],
      from: {
        email: env.senderEmail,
        name: env.senderName,
      },
      domain: env.domain,
      template_id: input.templateId ?? env.templateId,
    };

    let response: Response;
    try {
      response = await fetchImpl(MSG91_EMAIL_SEND_URL, {
        method: 'POST',
        headers: {
          authkey: env.authKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
    } catch (error) {
      throw createServiceUnavailableError(
        'MSG91 email delivery request failed or timed out',
        'Email delivery service temporarily unavailable',
        error,
      );
    }

    if (response.status === 429) {
      throw createRateLimitedError('MSG91 email rate limit exceeded');
    }

    if (response.status === 401 || response.status === 403) {
      throw new AppError({
        code: 'INTERNAL_ERROR',
        statusCode: 500,
        message: `MSG91 authentication rejected with status ${response.status}`,
        publicMessage: 'Email delivery configuration error',
      });
    }

    if (!response.ok) {
      throw createServiceUnavailableError(
        `MSG91 email endpoint returned status ${response.status}`,
        'Email delivery service temporarily unavailable',
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = (await response.json()) as Record<string, unknown>;
    } catch {
      throw createServiceUnavailableError(
        'MSG91 returned invalid JSON response',
        'Email delivery service temporarily unavailable',
      );
    }

    if (parsed['status'] === 'fail' || parsed['hasError'] === true) {
      throw createServiceUnavailableError(
        'MSG91 reported delivery failure',
        'Email delivery service temporarily unavailable',
      );
    }

    const data = parsed['data'] as Record<string, unknown> | undefined;
    const rawId = data?.['unique_id'] ?? parsed['request_id'];
    return {
      accepted: true,
      messageId: typeof rawId === 'string' ? rawId : null,
    };
  }

  return { sendTemplateEmail };
}
