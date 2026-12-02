// ---------------------------------------------------------------------------
// turiya.js — talks to the Turiya WhatsApp API (app.turiyainfotech.com).
//
// Send:   POST {TURIYA_BASE_URL}/REST/directApi/message
// Check:  POST {TURIYA_BASE_URL}/REST/directApi/getTemplateList  (read-only)
// Headers (as in Turiya's API page): Key, wabaNumber, content-type: application/json
//
// With DRY_RUN=true nothing is SENT: we only record what WOULD have been sent.
// The connection check is read-only, so it works in DRY_RUN too.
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
 * The JSON body sent to Turiya — matches the "Template- Text" example in
 * Turiya's Postman collection ("to" = mobile with country code, e.g. 919876543210).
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

/**
 * Turiya answers "200 OK" even for errors, e.g. [{"errorDescription":"InvalidKey","errorCode":1051}].
 * So we look inside the reply too.
 */
function bodyLooksLikeError(body) {
  if (Array.isArray(body)) return body.length > 0 && body.every((item) => bodyLooksLikeError(item));
  if (!body || typeof body !== 'object') return false;
  if (body.error || body.errors || body.errorCode || body.errorDescription) return true;
  if (body.success === false) return true;
  const status = String(body.status ?? '').toLowerCase();
  return ['error', 'failed', 'fail', 'failure'].includes(status);
}

/** Turiya's own error text, e.g. "InvalidKey (1051)", if the reply holds one. */
function turiyaErrorText(body) {
  const item = Array.isArray(body) ? body[0] : body;
  if (!item || typeof item !== 'object') return null;
  const desc = item.errorDescription || item.error?.message || item.error || item.message;
  if (!desc) return null;
  return `${typeof desc === 'string' ? desc : JSON.stringify(desc)}${item.errorCode ? ` (${item.errorCode})` : ''}`;
}

/** Plain-language problem with the Turiya settings in .env, or null when they look fine. */
export function settingsProblem() {
  const t = config.turiya;
  const missing = [];
  if (!t.baseUrl) missing.push('TURIYA_BASE_URL');
  if (!t.apiKey) missing.push('TURIYA_API_KEY');
  if (!t.wabaNumber) missing.push('WABA_NUMBER');
  if (missing.length) return `Missing in server/.env: ${missing.join(', ')}`;
  if (/[*•]/.test(t.apiKey)) return 'TURIYA_API_KEY contains * or • — that looks like a hidden key. Paste the real key.';
  if (/[\s"']/.test(t.apiKey)) return 'TURIYA_API_KEY contains spaces or quotes. Paste only the key itself.';
  if (!/^\d{10,15}$/.test(t.wabaNumber)) return 'WABA_NUMBER must be digits only with country code, e.g. 919876543210.';
  return null;
}

/** One POST to Turiya. Returns { ok, response: { http_status, body } | { error } }. */
async function postToTuriya(path, payload) {
  try {
    const res = await fetch(`${config.turiya.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Key: config.turiya.apiKey,
        wabaNumber: config.turiya.wabaNumber,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload ?? {}),
      signal: AbortSignal.timeout(config.turiya.timeoutMs),
    });
    const text = await res.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = text.slice(0, 4000);
    }
    return { ok: res.ok && !bodyLooksLikeError(body), response: { http_status: res.status, body } };
  } catch (err) {
    const message =
      err.name === 'TimeoutError'
        ? `Turiya did not answer within ${config.turiya.timeoutMs / 1000} seconds`
        : `Could not reach Turiya: ${err.cause?.code || err.message}`;
    return { ok: false, response: { error: message } };
  }
}

/**
 * Sends one birthday template.
 * forceLive: really send even in DRY_RUN — used ONLY by the single "test message" in Settings,
 * so the setup can be checked while the daily sending stays in test mode.
 * @returns {Promise<{ ok: boolean, dryRun: boolean, response: object|string }>}
 */
export async function sendBirthdayTemplate({ to, name, forceLive = false }) {
  const payload = buildTemplatePayload({ to, name });

  if (config.dryRun && !forceLive) {
    console.log(`[turiya] DRY_RUN — would send "${payload.template.name}" to ${to} (${payload.template.components[0].parameters[0].text})`);
    return {
      ok: true,
      dryRun: true,
      response: { dry_run: true, note: 'DRY_RUN=true — nothing was sent', url: messageUrl(), body: payload },
    };
  }

  const problem = turiyaConfigured() ? settingsProblem() : 'Turiya is not set up: fill TURIYA_BASE_URL, TURIYA_API_KEY, WABA_NUMBER, TEMPLATE_NAME and TEMPLATE_LANG in server/.env';
  if (problem) {
    return { ok: false, dryRun: false, response: { error: problem } };
  }

  const result = await postToTuriya('/REST/directApi/message', payload);
  if (!result.ok) {
    const r = result.response;
    console.warn(`[turiya] send to ${to} failed: ${r.error || `HTTP ${r.http_status} ${typeof r.body === 'string' ? r.body : JSON.stringify(r.body)}`}`);
  }
  return { ok: result.ok, dryRun: false, response: result.response };
}

// ---------- connection check (read-only) ----------

const NAME_KEYS = /^(name|template_?name|elementname)$/i;

/** Finds every template-like object (has a name) anywhere in Turiya's reply. */
function findTemplates(node, found = []) {
  if (Array.isArray(node)) {
    node.forEach((n) => findTemplates(n, found));
  } else if (node && typeof node === 'object') {
    const nameKey = Object.keys(node).find((k) => NAME_KEYS.test(k) && typeof node[k] === 'string');
    if (nameKey) found.push({ name: node[nameKey], raw: node });
    Object.values(node).forEach((v) => {
      if (v && typeof v === 'object') findTemplates(v, found);
    });
  }
  return found;
}

function pick(obj, regex) {
  if (!obj || typeof obj !== 'object') return null;
  const key = Object.keys(obj).find((k) => regex.test(k));
  const value = key ? obj[key] : null;
  if (value && typeof value === 'object') return value.code ?? value.name ?? JSON.stringify(value);
  return value ?? null;
}

/**
 * Asks Turiya for the template list. Sends NO WhatsApp message.
 * Tells us: does the key work, and does our template exist (and in which language / status).
 */
export async function checkConnection() {
  const problem = settingsProblem();
  if (problem) return { ok: false, keyWorks: false, error: problem };
  const result = await postToTuriya('/REST/directApi/getTemplateList', {});
  if (!result.ok) {
    const r = result.response;
    const status = r.http_status;
    const said = turiyaErrorText(r.body);
    let error = r.error || (said ? `Turiya says: ${said}` : `Turiya answered with an error (HTTP ${status})`);
    if (status === 401 || status === 403 || /invalid ?key/i.test(said || '')) {
      error = `Turiya refused the key or WABA number${said ? ` (${said})` : ''}. Check both values in server/.env.`;
    }
    return { ok: false, keyWorks: false, error, response: r };
  }

  const templates = findTemplates(result.response.body);
  const wanted = config.turiya.templateName.toLowerCase();
  const matches = templates.filter((t) => t.name.toLowerCase() === wanted);
  const summary = matches.map((m) => ({
    name: m.name,
    language: pick(m.raw, /^(language|lang|languagecode)$/i),
    status: pick(m.raw, /^(status|templatestatus|approvalstatus)$/i),
  }));
  return {
    ok: true,
    keyWorks: true,
    templateName: config.turiya.templateName,
    templateLang: config.turiya.templateLang,
    templateFound: matches.length > 0,
    templateMatches: summary,
    templateCount: templates.length,
    otherTemplates: [...new Set(templates.map((t) => t.name))].slice(0, 30),
    response: result.response,
  };
}
