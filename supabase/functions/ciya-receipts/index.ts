import { SmtpSession } from './smtp.js';
import { formatReceipt, receiptSubject } from './receipt.js';

type Receipt = {
  id: string;
  email: string;
  nombre: string;
  tickets: string[];
  created_at: string;
  lease_token: string;
};

type Outcome = 'accepted' | 'failed' | 'retry' | 'uncertain';

function optional(name: string): string {
  const value = Deno.env.get(name);
  return value && value.trim() ? value.trim() : '';
}

async function sendViaBrevo(receipt: Receipt, apiKey: string, sender: string): Promise<Outcome> {
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        sender: { name: 'CIYA Navidad 2026', email: sender },
        to: [{ email: receipt.email, name: receipt.nombre }],
        subject: receiptSubject,
        htmlContent: formatReceipt(receipt).html,
        headers: { idempotencyKey: receipt.id }
      })
    });
    if (response.ok) return 'accepted';
    const body = await response.json().catch(() => ({} as Record<string, unknown>));
    const message = String(body.message || body.code || '');
    if (body.code === 'duplicate_parameter' && /idempotency/i.test(message)) return 'accepted';
    if (response.status >= 500 || response.status === 429 || /limit|quota|rate|day/i.test(message)) return 'retry';
    return 'failed';
  } catch {
    // Brevo pudo aceptar el correo aunque se perdiera la respuesta HTTP.
    return 'uncertain';
  }
}

function secretMatches(supplied: string | null, expected: string | undefined): boolean {
  if (!supplied || !expected) return false;
  const encoder = new TextEncoder();
  const a = encoder.encode(supplied);
  const b = encoder.encode(expected);
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

Deno.serve(async (request) => {
  const workerSecret = Deno.env.get('CIYA_WORKER_SECRET');
  if (request.method !== 'POST' || !secretMatches(request.headers.get('x-ciya-worker-secret'), workerSecret)) {
    return new Response(null, { status: 403 });
  }
  const project = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('CIYA_SERVICE_ROLE_KEY');
  const smtpUser = optional('SMTP_USER');
  const smtpPass = optional('SMTP_PASS');
  const brevoKey = optional('BREVO_API_KEY');
  const sender = optional('CIYA_SENDER_EMAIL') || smtpUser;
  if (!project || !serviceKey) {
    return new Response('Falta configurar el proyecto de Supabase.', { status: 503 });
  }
  if (!sender || (!smtpPass && !brevoKey)) {
    return new Response('Falta configurar el correo transaccional.', { status: 503 });
  }

  async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const response = await fetch(project + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: serviceKey!, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify(args)
    });
    if (!response.ok) throw new Error(name + ' falló: ' + response.status);
    return response.json();
  }

  // pg_net espera hasta 60 s. Deja tiempo para el envío en curso y su cierre.
  const claimDeadline = performance.now() + 40000;
  let session: SmtpSession | null = null;
  let openSmtp = Boolean(smtpPass);
  let processed = 0;
  try {
    for (let claimed = 0; claimed < 25 && performance.now() < claimDeadline; claimed += 1) {
      const receipt = await rpc<Receipt | null>('ciya_receipts_take_one', {});
      if (!receipt) break;
      if (openSmtp) {
        openSmtp = false;
        try {
          session = await new SmtpSession({
            host: optional('SMTP_HOST') || 'smtp.gmail.com',
            port: Number(optional('SMTP_PORT') || 465),
            user: smtpUser || sender,
            pass: smtpPass,
            from: sender
          }).open();
        } catch {
          session = null;
        }
      }
      let outcome: Outcome = 'retry';
      if (session) {
        outcome = await session.send(receipt);
        if (session.dead) { await session.close(); session = null; }
      }
      if (outcome === 'retry' && brevoKey) outcome = await sendViaBrevo(receipt, brevoKey, sender);
      const finished = await rpc<boolean>('ciya_receipts_finish_attempt', {
        receipt_id: receipt.id, lease_token: receipt.lease_token, outcome
      });
      if (finished) processed += 1;
    }
  } catch {
    return new Response('Cola temporalmente no disponible.', { status: 503 });
  } finally {
    if (session) await session.close();
  }
  return Response.json({ processed });
});
