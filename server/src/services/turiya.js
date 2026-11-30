// ---------------------------------------------------------------------------
// turiya.js — sends the WhatsApp template message through the Turiya API.
//
// POST {TURIYA_BASE_URL}/REST/directApi/message
// headers: key, wabaNumber, content-type: application/json
//
// With DRY_RUN=true nothing is sent: we only record what WOULD have been sent.
// ---------------------------------------------------------------------------
import { config, turiyaConfigured } from '../config.js';

/** WhatsApp does not allow new lines, tabs or 4+ spaces in template values. */
function safeParam(text) {
  return String(text ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 200);
}

export function messageUrl() {
  return `${config.turiya.baseUrl}/REST/directApi/message`;
}

/**
 * The JSON body sent to Turiya. NOTE: the spec did not name the recipient
 * field; "to" is the standard WhatsApp Cloud API field — confirm with Turiya.
 */
export function buildTemplatePayload({ to, name }) {
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: config.turiya.templateName,
      language: { policy: 'deterministic', code: config.turiya.templateLang },
      components: [
        {
          type: 'body',
          parameters: [{ type: 'text', text: safeParam(name) }],
        },
      ],
    },
  };
}

/** Some APIs answer "200 OK" but put an error inside the reply. Catch that too. */
function bodyLooksLikeError(body) {
  if (!body || typeof body !== 'object') return false;
  if (body.error || body.errors) return true;
  if (body.success === false) return true;
  const status = String(body.status ?? '').toLowerCase();
  return ['error', 'failed', 'fail', 'failure'].includes(status);
}

/**
 * Sends one birthday template.
 * @returns {Promise<{ ok: boolean, dryRun: boolean, response: object|string }>}
 */
export async function sendBirthdayTemplate({ to, name }) {
  const payload = buildTemplatePayload({ to, name });

  if (config.dryRun) {
    console.log(`[turiya] DRY_RUN — would send "${payload.template.name}" to ${to} (${payload.template.components[0].parameters[0].text})`);
    return {
      ok: true,
      dryRun: true,
      response: { dry_run: true, note: 'DRY_RUN=true — nothing was sent', url: messageUrl(), body: payload },
    };
  }

  if (!turiyaConfigured()) {
    return {
      ok: false,
      dryRun: false,
      response: { error: 'Turiya is not set up: fill TURIYA_BASE_URL, TURIYA_API_KEY, WABA_NUMBER, TEMPLATE_NAME and TEMPLATE_LANG in server/.env' },
    };
  }

  try {
    const res = await fetch(messageUrl(), {
      method: 'POST',
      headers: {
        key: config.turiya.apiKey,
        wabaNumber: config.turiya.wabaNumber,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(config.turiya.timeoutMs),
    });
    const text = await res.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = text.slice(0, 4000);
    }
    const ok = res.ok && !bodyLooksLikeError(body);
    if (!ok) console.warn(`[turiya] send to ${to} failed: HTTP ${res.status} ${typeof body === 'string' ? body : JSON.stringify(body)}`);
    return { ok, dryRun: false, response: { http_status: res.status, body } };
  } catch (err) {
    const message = err.name === 'TimeoutError'
      ? `Turiya did not answer within ${config.turiya.timeoutMs / 1000} seconds`
      : `Could not reach Turiya: ${err.cause?.code || err.message}`;
    console.warn(`[turiya] send to ${to} failed: ${message}`);
    return { ok: false, dryRun: false, response: { error: message } };
  }
}
