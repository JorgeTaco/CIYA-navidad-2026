export const receiptSubject = 'Acreditación confirmada · CIYA Navidad 2026';

const title = 'Acreditación confirmada';
const confirmation = 'Tu acreditación para CIYA Navidad 2026 quedó registrada.';
const section = 'Boletos de la Gran Ruleta Digital';
const noTickets = 'Todavía no tienes boletos. Confirma tu mensaje del Muro de la Empatía en Recepción Solidaria para obtener tu boleto base.';
const instructions = 'Si ganas, presenta tu identificación ante la Comisión en 45 segundos.';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export function formatReceipt(receipt, now = new Date()) {
  const registeredAt = receipt.created_at ? new Date(receipt.created_at) : now;
  const date = new Intl.DateTimeFormat('es-EC', {
    timeZone: 'America/Guayaquil', dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23'
  }).format(Number.isNaN(registeredAt.getTime()) ? now : registeredAt);
  const greeting = receipt.nombre ? 'Hola, ' + receipt.nombre + '.' : 'Hola.';
  const dateLabel = 'Fecha de acreditación · ' + date + ' (Ecuador)';
  const tickets = receipt.tickets || [];
  const ticketCount = tickets.length + (tickets.length === 1 ? ' boleto' : ' boletos');
  const ticketText = tickets.length ? [ticketCount, ...tickets].join('\r\n') : noTickets;
  const ticketHtml = tickets.length
    ? `<p style="margin:0 0 8px">${ticketCount}</p>
        <ul style="margin:0;padding-left:24px">${tickets.map((code) =>
      `<li style="margin:0 0 4px;font-family:monospace;overflow-wrap:anywhere">${escapeHtml(code)}</li>`).join('')}</ul>`
    : `<p style="margin:0">${noTickets}</p>`;

  const text = [title, greeting, confirmation, dateLabel, section + '\r\n' + ticketText, instructions].join('\r\n\r\n');
  const html = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background-color:#eef3fa;color:#172c44;font-family:Arial,sans-serif;font-size:16px;line-height:1.55">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#eef3fa">
    <tr><td align="center" style="padding:20px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #dae3ef">
        <tr><td style="padding:20px 22px;background-color:#173c62;color:#ffffff">
          <p style="margin:0 0 4px;font-size:14px">CIYA Navidad 2026 · UTC</p>
          <h1 style="margin:0;font-size:25px;line-height:1.25">${title}</h1>
        </td></tr>
        <tr><td style="padding:22px">
          <p style="margin:0 0 10px">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 10px">${confirmation}</p>
          <p style="margin:0 0 20px;font-size:14px;color:#425976">${dateLabel}</p>
          <div style="background-color:#eef3fa;border-left:4px solid #245587;padding:12px 14px">
            <h2 style="font-size:17px;margin:0 0 6px">${section}</h2>
            ${ticketHtml}
          </div>
          <p style="margin:18px 0 0">${instructions}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  return { text, html };
}
