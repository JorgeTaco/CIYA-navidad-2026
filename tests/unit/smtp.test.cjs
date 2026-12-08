const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const moduleUrl = pathToFileURL(path.join(__dirname, '..', '..', 'supabase', 'functions', 'ciya-receipts', 'smtp.js')).href;
let loaded;

async function smtp() {
  if (!loaded) loaded = import(moduleUrl);
  return loaded;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Servidor falso: entrega una línea de respuesta por cada lectura del cliente.
function fakeServer(lines) {
  let index = 0;
  const written = [];
  const readable = new ReadableStream({
    pull(controller) {
      if (index >= lines.length) { controller.close(); return; }
      controller.enqueue(encoder.encode(lines[index++] + '\r\n'));
    }
  });
  const writable = new WritableStream({
    write(chunk) { written.push(decoder.decode(chunk)); }
  });
  const conn = {
    readable, writable, written, closed: false,
    close() { this.closed = true; }
  };
  return conn;
}

function session(mod, conn, extra) {
  return new mod.SmtpSession(Object.assign({
    host: 'smtp.example.test', port: 465,
    user: 'ciya@example.test', pass: 'clave16caracteres',
    from: 'ciya@example.test',
    connect: async () => conn
  }, extra || {}));
}

const greeting = [
  '220 smtp.example.test ESMTP ready',
  '250-smtp.example.test Hello',
  '250-PIPELINING',
  '250 AUTH PLAIN LOGIN',
  '334 VXNlcm5hbWU6',
  '334 UGFzc3dvcmQ6',
  '235 2.7.0 Accepted'
];

const receipt = {
  id: '11111111-2222-3333-4444-555555555555',
  email: 'estudiante@utc.edu.ec',
  nombre: 'Joel Punina',
  tickets: ['CIYA-2026-000001', 'CIYA-2026-000002'],
  created_at: '2026-12-04T18:00:00.000Z'
};

test('takeReply devuelve null mientras la respuesta esté incompleta', async () => {
  const mod = await smtp();
  assert.equal(mod.takeReply(''), null);
  assert.equal(mod.takeReply('250-smtp'), null);
  assert.equal(mod.takeReply('250-primera\r\n250-seg'), null);
  const complete = mod.takeReply('220-lista A\r\n220 listo\r\nsobra');
  assert.equal(complete.code, 220);
  assert.equal(complete.rest, 'sobra');
  assert.match(complete.text, /lista A/);
});

test('classifyReply separa éxito, rechazo transitorio y rechazo permanente', async () => {
  const mod = await smtp();
  assert.equal(mod.classifyReply({ code: 250, text: '250 queued' }), 'accepted');
  assert.equal(mod.classifyReply({ code: 421, text: '421 4.7.0 Try again later' }), 'retry');
  assert.equal(mod.classifyReply({ code: 550, text: '550 5.7.1 Daily sending quota exceeded' }), 'retry');
  assert.equal(mod.classifyReply({ code: 550, text: '550 5.1.1 The email account does not exist' }), 'failed');
});

test('el mensaje incluye las versiones HTML y de texto en UTF-8', async () => {
  const mod = await smtp();
  const message = mod.buildMessage(
    { id: 'abc', email: 'alguien@utc.edu.ec', nombre: 'María José <CIYA>', tickets: ['CIYA-2026-000001'],
      created_at: '2026-12-04T22:05:00Z' },
    'ciya@example.test', new Date('2026-12-05T16:00:00Z')
  );
  assert.match(message, /^From: CIYA Navidad 2026 <ciya@example\.test>\r\n/);
  assert.match(message, /Subject: =\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=/);
  const boundary = /multipart\/alternative; boundary="([^"]+)"/.exec(message)[1];
  const [plain, html] = message.split('--' + boundary).slice(1, 3).map(part => {
    const [headers, body] = part.split('\r\n\r\n');
    assert.match(headers, /charset=utf-8/);
    assert.match(headers, /base64/);
    assert.ok(body.split('\r\n').every(line => line.length <= 76));
    return Buffer.from(body, 'base64').toString('utf8');
  });
  assert.match(plain, /María José <CIYA>/);
  assert.match(html, /María José &lt;CIYA&gt;/);
  for (const body of [plain, html]) {
    assert.match(body, /Acreditación confirmada/);
    assert.match(body, /4 de diciembre de 2026.*17:05/u);
    assert.match(body, /1 boleto/);
    assert.match(body, /CIYA-2026-000001/);
  }
  assert.match(message, /\r\n$/);
  assert.equal(mod.dotStuff('.inicio\r\nnormal\r\n..ya escapado'), '..inicio\r\nnormal\r\n...ya escapado');
});

test('la acreditación sin boletos explica cómo obtener el boleto base', async () => {
  const { formatReceipt } = await import(new URL('./receipt.js', moduleUrl));
  const { text, html } = formatReceipt({ ...receipt, tickets: [] });
  for (const body of [text, html]) {
    assert.match(body, /Todavía no tienes boletos/);
    assert.match(body, /Confirma tu mensaje del Muro de la Empatía en Recepción Solidaria/);
  }
});

test('la cabecera UTF-8 conserva los nombres largos con acentos', async () => {
  const mod = await smtp();
  const name = 'María Fernanda de los Ángeles Del Parque del Castillo García López';
  const words = mod.encodeHeader(name).split('\r\n ');
  assert.ok(words.length > 1);
  assert.ok(words.every(word => word.length <= 75));
  assert.equal(words.map(word => Buffer.from(word.slice(10, -2), 'base64').toString('utf8')).join(''), name);
});

test('una sesión completa acepta el comprobante y reutiliza el socket', async () => {
  const mod = await smtp();
  const conn = fakeServer(greeting.concat([
    '250 2.1.0 OK',
    '251 2.1.5 OK',
    '354 End data with <CR><LF>.<CR><LF>',
    '250 2.0.0 OK: queued as ABC123',
    '221 2.0.0 Bye'
  ]));
  const s = await session(mod, conn).open();
  const outcome = await s.send(receipt);
  await s.close();

  assert.equal(outcome, 'accepted');
  assert.equal(conn.closed, true);
  const lines = conn.written.join('').split('\r\n').filter(Boolean);
  assert.equal(lines[0], 'EHLO ciya.navidad.ec');
  assert.equal(lines[1], 'AUTH LOGIN');
  assert.equal(lines[4], 'MAIL FROM:<ciya@example.test>');
  assert.equal(lines[5], 'RCPT TO:<estudiante@utc.edu.ec>');
  assert.equal(lines[6], 'DATA');
  assert.match(lines[7], /^From: CIYA Navidad 2026/);
  assert.match(lines[lines.length - 2], /^\.\r\n$|^\.+$/);
  assert.equal(lines[lines.length - 1], 'QUIT');
});

test('un destinatario inexistente marca failed y cierra la transacción', async () => {
  const mod = await smtp();
  const conn = fakeServer(greeting.concat([
    '250 2.1.0 OK',
    '550 5.1.1 The email account that you tried to reach does not exist',
    '250 2.0.0 OK reset',
    '221 2.0.0 Bye'
  ]));
  const s = await session(mod, conn).open();
  const outcome = await s.send(receipt);
  const reset = conn.written.join('').split('\r\n').filter(Boolean);
  assert.equal(outcome, 'failed');
  assert.ok(reset.includes('RSET'), 'debe reiniciar la sesión tras el rechazo');
  await s.close();
});

test('un límite diario del proveedor se marca para reintento', async () => {
  const mod = await smtp();
  const conn = fakeServer(greeting.concat([
    '250 2.1.0 OK',
    '421 4.7.0 Temporary System Problem. Try again later',
    '250 2.0.0 OK reset',
    '221 2.0.0 Bye'
  ]));
  const s = await session(mod, conn).open();
  assert.equal(await s.send(receipt), 'retry');
  await s.close();
});

test('si el servidor se corta antes de DATA el comprobante admite reintento', async () => {
  const mod = await smtp();
  const conn = fakeServer(greeting);
  const s = await session(mod, conn).open();
  assert.equal(await s.send(receipt), 'retry');
  assert.equal(await s.send(receipt), 'retry');
  await s.close();
});

test('si se pierde la respuesta final de DATA el envío queda incierto', async () => {
  const mod = await smtp();
  const conn = fakeServer(greeting.concat(['250 remitente', '250 destinatario', '354 enviar mensaje']));
  const s = await session(mod, conn).open();
  assert.equal(await s.send(receipt), 'uncertain');
  assert.equal(s.dead, true);
  assert.match(conn.written.at(-1), /\r\n\.\r\n$/);
  await s.close();
});

test('un saludo inesperado libera la conexión', async () => {
  const mod = await smtp();
  const conn = fakeServer(['554 no service']);
  const s = session(mod, conn);
  await assert.rejects(() => s.open(), /Saludo SMTP/);
  assert.equal(conn.closed, true);
  assert.equal(s.conn, null);
});

test('una conexión que termina de abrir tras el plazo SMTP se cierra', async () => {
  const mod = await smtp();
  const conn = fakeServer([]);
  let resolveConnection;
  const pending = new Promise((resolve) => { resolveConnection = resolve; });
  const s = session(mod, conn, { connect: () => pending, timeoutMs: 5 });

  await assert.rejects(() => s.open(), /Tiempo de espera SMTP agotado/);
  resolveConnection(conn);
  await pending;

  assert.equal(conn.closed, true);
  assert.equal(s.conn, null);
});
