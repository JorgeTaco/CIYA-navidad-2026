// Cliente SMTP mínimo para los comprobantes de CIYA Navidad 2026.
//
// No usa librerías externas: recibe una fábrica de conexiones para poder
// probarlo con Node sin sockets reales y con Deno.connectTls en producción
// (Gmail SMTP sobre TLS implícito, puerto 465).

import { formatReceipt, receiptSubject } from './receipt.js';

const encoder = new TextEncoder();

export function utf8(text) {
  return encoder.encode(String(text ?? ''));
}

export function base64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function isAscii(text) {
  for (const char of String(text ?? '')) {
    const code = char.codePointAt(0);
    if (code < 32 || code > 126) return false;
  }
  return true;
}

export function encodeHeader(text) {
  const value = String(text ?? '');
  if (isAscii(value)) return value;
  const words = [];
  let chunk = [];
  for (const char of value) {
    const bytes = utf8(char);
    // Cada palabra codificada admite hasta 75 caracteres, incluidos los delimitadores.
    if (chunk.length + bytes.length > 45) {
      words.push(base64(chunk));
      chunk = [];
    }
    chunk.push(...bytes);
  }
  words.push(base64(chunk));
  return words.map((word) => '=?UTF-8?B?' + word + '?=').join('\r\n ');
}

// Cada línea que empieza con un punto se duplica para no cerrar el DATA.
export function dotStuff(message) {
  return String(message).replace(/(^|\r\n)\./g, '$1..');
}

function mimePart(boundary, mediaType, content) {
  return [
    '--' + boundary,
    'Content-Type: ' + mediaType + '; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64(utf8(content)).match(/.{1,76}/g).join('\r\n')
  ].join('\r\n');
}

export function buildMessage(receipt, sender, now = new Date(), messageId) {
  const boundary = 'ciya_receipt_alternative';
  const body = formatReceipt(receipt, now);
  const headers = [
    'From: CIYA Navidad 2026 <' + sender + '>',
    'To: ' + encodeHeader(receipt.nombre || '') + ' <' + receipt.email + '>',
    'Subject: ' + encodeHeader(receiptSubject),
    'Date: ' + now.toUTCString(),
    'Message-ID: <' + (messageId || receipt.id || String(now.getTime())) + '@ciya.navidad.ec>',
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"'
  ];
  return [
    headers.join('\r\n'), '', mimePart(boundary, 'text/plain', body.text),
    mimePart(boundary, 'text/html', body.html), '--' + boundary + '--', ''
  ].join('\r\n');
}

// Devuelve una respuesta SMTP completa o null si aún está incompleta.
export function takeReply(buffer) {
  const lines = [];
  let start = 0;
  while (start < buffer.length) {
    const end = buffer.indexOf('\n', start);
    if (end < 0) return null;
    const line = buffer.slice(start, end).replace(/\r$/, '');
    start = end + 1;
    lines.push(line);
    const match = /^\d{3}([ -])/.exec(line);
    if (match && match[1] === ' ') {
      return { code: Number(line.slice(0, 3)), text: lines.join('\n'), rest: buffer.slice(start) };
    }
  }
  return null;
}

const rateLimitWords = /limit|quota|rate|try again|temporar|temporarily|exceeded|unavailable|too many|denied|again later|superado/i;

export function classifyReply(reply) {
  const code = reply && Number(reply.code);
  const text = (reply && reply.text) || '';
  if (code >= 200 && code < 300) return 'accepted';
  if (code >= 400 && code < 500) return 'retry';
  if (rateLimitWords.test(text)) return 'retry';
  return 'failed';
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise(function (_, reject) {
    timer = setTimeout(function () { reject(new Error('Tiempo de espera SMTP agotado.')); }, ms);
  });
  return Promise.race([promise, timeout]).finally(function () { clearTimeout(timer); });
}

export class SmtpSession {
  constructor(options) {
    const opts = options || {};
    this.host = opts.host || 'smtp.gmail.com';
    this.port = opts.port || 465;
    this.user = opts.user || '';
    this.pass = opts.pass || '';
    this.from = opts.from || this.user;
    this.connect = opts.connect || defaultConnect;
    this.timeoutMs = opts.timeoutMs || 15000;
    this.buffer = '';
    this.decoder = new TextDecoder();
    this.dead = false;
    this.conn = null;
    this.reader = null;
    this.writer = null;
  }

  async open() {
    let connection;
    try {
      connection = this.connect({ host: this.host, port: this.port });
      this.conn = await withTimeout(connection, this.timeoutMs);
      this.reader = this.conn.readable.getReader();
      this.writer = this.conn.writable.getWriter();
      const greeting = await this.readReply();
      if (greeting.code !== 220) throw new Error('Saludo SMTP inesperado: ' + greeting.text);
      await this.ok(await this.command('EHLO ciya.navidad.ec'), [250]);
      await this.ok(await this.command('AUTH LOGIN'), [334]);
      await this.ok(await this.command(base64(utf8(this.user))), [334]);
      await this.ok(await this.command(base64(utf8(this.pass))), [235]);
      return this;
    } catch (error) {
      this.dead = true;
      if (!this.conn && connection) {
        // La espera puede vencer aunque el sistema siga abriendo el socket.
        connection.then((conn) => conn.close()).catch(() => {});
      }
      await this.close();
      throw error;
    }
  }

  ok(reply, codes) {
    if (codes.indexOf(reply.code) === -1) throw new Error('Respuesta SMTP ' + reply.text);
    return reply;
  }

  async write(text) {
    await withTimeout(this.writer.write(encoder.encode(text)), this.timeoutMs);
  }

  async command(line) {
    await this.write(line + '\r\n');
    return this.readReply();
  }

  async readReply() {
    for (;;) {
      const found = takeReply(this.buffer);
      if (found) { this.buffer = found.rest; return { code: found.code, text: found.text }; }
      const chunk = await withTimeout(this.reader.read(), this.timeoutMs);
      if (chunk.done) throw new Error('El servidor SMTP cerró la conexión.');
      this.buffer += this.decoder.decode(chunk.value, { stream: true });
    }
  }

  async reset() {
    const reply = await this.command('RSET');
    if (reply.code !== 250) throw new Error('No se pudo reiniciar la sesión: ' + reply.text);
  }

  async send(receipt) {
    if (this.dead || !this.conn) return 'retry';
    const message = dotStuff(buildMessage(receipt, this.from));
    let awaitingAcceptance = false;
    let reply;
    try {
      reply = await this.command('MAIL FROM:<' + this.from + '>');
      if (reply.code !== 250) return classifyReply(reply);
      reply = await this.command('RCPT TO:<' + receipt.email + '>');
      if (reply.code !== 250 && reply.code !== 251) return this.recover(classifyReply(reply));
      reply = await this.command('DATA');
      if (reply.code !== 354) return this.recover(classifyReply(reply));
      // La conexión puede perderse después de que el servidor haya recibido el mensaje completo.
      awaitingAcceptance = true;
      await this.write(message.replace(/\r\n$/, '') + '\r\n.\r\n');
      reply = await this.readReply();
      if (reply.code !== 250) return this.recover(classifyReply(reply));
      return 'accepted';
    } catch (error) {
      this.dead = true;
      return awaitingAcceptance ? 'uncertain' : 'retry';
    }
  }

  // Un rechazo no destruye la sesión: se cierra la transacción y se sigue.
  async recover(outcome) {
    try { await this.reset(); } catch (error) { this.dead = true; }
    return outcome;
  }

  async close() {
    if (!this.conn) return;
    try { if (!this.dead) await this.command('QUIT'); } catch (error) { /* la conexión ya no sirve */ }
    try { if (this.reader) this.reader.cancel().catch(function () {}); } catch (error) { /* sin efecto */ }
    try { if (this.writer) this.writer.releaseLock(); } catch (error) { /* sin efecto */ }
    try { await this.conn.close(); } catch (error) { /* sin efecto */ }
    this.conn = null;
    this.dead = true;
  }
}

function defaultConnect(target) {
  if (typeof Deno === 'undefined' || typeof Deno.connectTls !== 'function') {
    return Promise.reject(new Error('Este entorno no permite sockets TLS.'));
  }
  return Deno.connectTls({ hostname: target.host, port: target.port });
}
