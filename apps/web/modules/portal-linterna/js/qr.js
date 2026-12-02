(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Sound = window.CIYA_SOUND;
  const QRCode = window.CIYA_QR_CODE;
  const GoldAdmin = window.CIYA_QR_GOLD_ADMIN;
  const esc = UI.escapeHtml;
  const id = new URLSearchParams(location.search).get('id');
  let activeGold;
  const backToPortal = '<a class="btn ghost" href="portal.html">Volver al portal</a>';

  function link(item) { return 'qr.html?id=' + encodeURIComponent(item.id); }
  function activityQr(href, label, hint) {
    if (!QRCode) return '';
    const caption = hint ? '<span class="qr-scan-hint">' + esc(hint) + '</span>' : '';
    return '<div class="qr-code-box">' + QRCode.toSvg(new URL(href, location.href).href, { label }) + caption + '</div>';
  }

  function renderQrCard(item, badge, title, qrLabel, hint) {
    return '<article class="card qr-message-card qr-sheet">' +
      '<div class="qr-card-body"><span class="badge">' + esc(badge) + '</span>' +
      '<h3 style="margin-top:0.7rem">' + esc(title) + '</h3></div>' +
      activityQr(link(item), qrLabel, hint) + '</article>';
  }

  function shell() {
    return `
      <main class="container" id="ruta-index" hidden></main>
      <main class="container narrow" id="ruta-detalle" hidden></main>
      <nav class="container narrow route-shortcuts" aria-label="Actividades del evento">
        <a class="btn primary" href="portal.html?modo=linterna#linterna">Abrir Modo Linterna</a>
        <a class="btn" href="portal.html?modo=buzon" aria-label="Ir al Buzón Compilando Deseos 2027">Ir al Buzón 2027</a>
      </nav>`;
  }

  function renderIndex(catalog) {
    const target = document.getElementById('ruta-index');
    const detail = document.getElementById('ruta-detalle');
    target.hidden = false;
    detail.hidden = true;
    document.title = 'Ruta Tecnológica QR | CIYA Navidad 2026';
    target.innerHTML = `
      <nav class="route-back" aria-label="Navegación de actividad">
        <a class="btn ghost" href="portal.html"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg> Volver al portal</a>
      </nav>
      <div class="event-hero route-hero">
        <span class="feature-icon">${UI.icon('qr_code_scanner')}</span>
        <h1>Ruta Tecnológica QR</h1>
        <p>Consulta las ubicaciones y prepara los códigos para colocar en la facultad.</p>
        <nav class="section-links" aria-label="Contenido de la ruta">
          <a href="#mensajes">Mensajes</a>
          <a href="#trivias">Trivias</a>
          <a href="#memes">Memes</a>
          <a href="#dorados">QR Dorados</a>
          <a href="#zona-instagrameable">Zona Instagrameable</a>
        </nav>
      </div>
      <section class="section qr-print-group" id="mensajes">
        <h2>Mensajes navideños</h2>
        <div class="grid auto" id="lista-mensajes"></div>
      </section>
      <section class="section qr-print-group" id="trivias">
        <h2>Trivias relámpago</h2>
        <div class="grid auto" id="lista-trivias"></div>
      </section>
      <section class="section qr-print-group" id="memes">
        <h2>Memes de la Ruta QR</h2>
        <div class="grid auto" id="lista-memes"></div>
      </section>
      ${GoldAdmin.template()}
      <section class="section card qr-sheet" id="zona-instagrameable">
        <h2>Zona Instagrameable · Buzón 2027</h2>
        <p>Imprime este código QR y colócalo junto al Rincón Instagrameable para enviar frases a «Compilando Deseos 2027».</p>
        ${activityQr('portal.html?modo=buzon', 'Código QR del Buzón 2027', 'Escanea con tu teléfono para abrir el buzón')}
        <a class="btn" href="portal.html?modo=buzon">Abrir el buzón</a>
      </section>
      <section class="section card">
        <h2>Impresión de la ruta</h2>
        <p class="muted">Cada código QR ocupa una hoja A4.</p>
        <div class="row"><button class="btn" type="button" data-print-route>Imprimir códigos QR</button></div>
      </section>`;

    document.getElementById('lista-mensajes').innerHTML = catalog.mensajesQR.map(function (m) {
      return renderQrCard(m, m.ubicacion, m.titulo, 'Código QR para ' + m.titulo, 'Escanea con tu teléfono para abrir el mensaje');
    }).join('');
    document.getElementById('lista-trivias').innerHTML = catalog.trivias.map(function (t) {
      return renderQrCard(t, t.ubicacion, 'Trivia relámpago', 'Código QR para trivia en ' + t.ubicacion, 'Escanea con tu teléfono para responder la trivia');
    }).join('');
    document.getElementById('lista-memes').innerHTML = catalog.memes.map(function (m) {
      return renderQrCard(m, m.ubicacion || 'Meme', m.plantilla, 'Código QR para meme ' + m.plantilla, 'Escanea con tu teléfono para ver el meme');
    }).join('');
    target.querySelector('[data-print-route]').onclick = function () { window.print(); };
    GoldAdmin.setup();
    if (location.hash === '#dorados') document.getElementById('dorados').scrollIntoView();
  }

  async function renderCatalog() {
    if (!await UI.requireAccount('rutaqr', 'Ruta Tecnológica QR') || activeGold !== null) return;
    const target = document.getElementById('ruta-index');
    document.getElementById('ruta-detalle').hidden = true;
    target.hidden = false;
    target.innerHTML = '<p class="card" role="status">Cargando los códigos QR…</p>';
    try {
      const catalog = await Store.qrRoute();
      if (activeGold === null) renderIndex(catalog);
    } catch (error) {
      if (activeGold === null) {
        target.innerHTML = '<p class="card" role="alert">No se pudo cargar la ruta. ' + esc(error.message) + '</p>';
      }
    }
  }

  async function renderDetail() {
    document.getElementById('ruta-index').hidden = true;
    const target = document.getElementById('ruta-detalle');
    target.hidden = false;

    if (/^dorado-[1-3]$/.test(id)) {
      target.innerHTML = '<article class="event-hero qr-story gold-view"><h1>QR Dorados</h1>' +
        '<p>Escanea el QR Dorado impreso en la facultad para obtener el código de canje.</p>' + backToPortal + '</article>';
      document.title = 'QR Dorados | CIYA Navidad 2026';
      return;
    }

    target.innerHTML = '<p class="card" role="status">Cargando la actividad…</p>';
    let activity;
    try {
      activity = await Store.qrActivity(id);
    } catch {
      if (activeGold === null) {
        target.innerHTML = '<article class="event-hero qr-story"><h1>Actividad no disponible</h1>' +
          '<p>Revisa tu conexión e intenta abrir el código de nuevo.</p>' + backToPortal + '</article>';
      }
      return;
    }
    if (activeGold !== null) return;

    if (activity?.kind === 'mensaje') {
      target.innerHTML = '<article class="event-hero qr-story"><span class="kicker">' + esc(activity.ubicacion) + '</span>' +
        '<h1>' + esc(activity.titulo) + '</h1><p class="qr-message">' + esc(activity.texto) + '</p>' +
        backToPortal + '</article>';
    } else if (activity?.kind === 'trivia') {
      target.innerHTML = '<article class="event-hero qr-story"><span class="kicker">' + esc(activity.ubicacion) +
        ' · Trivia relámpago</span><h1>' + esc(activity.pregunta) + '</h1>' +
        '<div id="opciones"></div><div id="resultado-trivia" role="status"></div>' + backToPortal + '</article>';
      document.getElementById('opciones').innerHTML = activity.opciones.map(function (opcion, index) {
        return '<button class="btn trivia-option" aria-pressed="false" data-index="' + index + '"><span>' + String.fromCharCode(65 + index) + '</span>' + esc(opcion) + '</button>';
      }).join('');
      document.querySelectorAll('.trivia-option').forEach(function (button) {
        button.addEventListener('click', function () {
          const index = Number(button.dataset.index);
          document.querySelectorAll('.trivia-option').forEach(function (option) {
            option.classList.remove('correct', 'wrong');
            option.setAttribute('aria-pressed', option === button);
          });
          const correcta = index === activity.correcta;
          button.classList.add(correcta ? 'correct' : 'wrong');
          document.getElementById('resultado-trivia').innerHTML = '<p><strong>' + (correcta ? 'Respuesta correcta. ' : 'Respuesta incorrecta. ') + '</strong>' + esc(correcta ? activity.remate : 'La respuesta es ' + activity.opciones[activity.correcta] + '. ' + activity.remate) + '</p>';
          Sound.enable();
          if (correcta) Sound.success(); else Sound.beep();
        });
      });
    } else if (activity?.kind === 'meme') {
      const imageHtml = activity.imagen
        ? '<figure class="qr-meme-media"><img src="' + esc(activity.imagen) + '" alt="' + esc(activity.plantilla) + '"></figure>'
        : '';
      target.innerHTML = '<article class="event-hero qr-story">' + imageHtml + backToPortal + '</article>';
    } else {
      target.innerHTML = '<article class="event-hero qr-story"><h1>Código no encontrado</h1>' + backToPortal + '</article>';
    }
    const heading = target.querySelector('h1');
    document.title = (heading ? heading.textContent : (activity?.plantilla || 'Código QR')) + ' | CIYA Navidad 2026';
  }

  function renderGold(secret) {
    document.getElementById('ruta-index').hidden = true;
    const target = document.getElementById('ruta-detalle');
    target.hidden = false;
    target.innerHTML = `
      <article class="event-hero qr-story gold-view">
        <h1 id="gold-title">QR Dorado CIYA 2026</h1>
        <p id="gold-status" role="status"></p>
        <div id="gold-reward" hidden>
          <p class="qr-message">Acabas de desbloquear un premio instantáneo y +3 boletos extra para la Gran Ruleta Digital.</p>
          <div class="gold-credential">
            <span>Código de canje</span>
            <code class="gold-code" id="gold-code"></code>
          </div>
          <p><strong>¿Qué debes hacer?</strong> Toma una captura de pantalla ahora mismo y preséntate en la Mesa de Recepción Solidaria mientras el registro siga abierto. El canje es válido únicamente para el primer estudiante que lo complete.</p>
        </div>
        <button class="btn" id="gold-refresh" type="button" hidden>Revisar disponibilidad</button>
        ${backToPortal}
      </article>`;
    document.title = 'QR Dorado | CIYA Navidad 2026';

    const button = document.getElementById('gold-refresh');
    const status = document.getElementById('gold-status');
    const title = document.getElementById('gold-title');
    const reward = document.getElementById('gold-reward');
    const code = document.getElementById('gold-code');
    if (!Store.configured()) {
      status.textContent = 'La clave de canje no está disponible en este momento.';
      return;
    }
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(secret)) {
      status.textContent = 'Código no válido.';
      return;
    }
    async function loadGold() {
      if (button.disabled) return;
      button.disabled = true;
      status.hidden = false;
      status.textContent = 'Consultando disponibilidad…';
      title.textContent = 'QR Dorado CIYA 2026';
      reward.hidden = true;
      code.textContent = '';
      try {
        const result = await Store.gold(secret);
        const labels = {
          invalid: 'Código no válido.', claimed: 'Este QR Dorado ya fue canjeado.',
          scanned: 'Este QR Dorado solo se puede escanear una vez. Ya no está disponible para canje.',
          closed: 'Recepción ya selló los registros de canje.'
        };
        button.hidden = result.status === 'invalid';
        if (labels[result.status]) {
          status.textContent = labels[result.status];
          return;
        }
        const credential = /^CIYA-ORO-0[1-3]-([A-F0-9]{10})$/.exec(result.code);
        if (result.status !== 'available' || !credential) {
          throw new Error('La clave de canje no está disponible en este momento.');
        }
        title.textContent = '¡BINGO! ENCONTRASTE UN QR DORADO CIYA 2026';
        code.textContent = credential[1];
        status.hidden = true;
        reward.hidden = false;
      } catch (error) {
        status.textContent = error.message;
        button.hidden = false;
      } finally {
        button.disabled = false;
      }
    }
    button.addEventListener('click', loadGold);
    loadGold();
  }

  function renderRoute() {
    const secret = new URLSearchParams(location.hash.slice(1)).get('dorado');
    if (secret === activeGold) return;
    activeGold = secret;
    UI.initNav(secret || id ? 'qr' : 'rutaqr');
    if (secret) renderGold(secret);
    else if (id) renderDetail();
    else renderCatalog();
  }

  function mount() {
    document.getElementById('qr-root').innerHTML = shell();
  }

  mount();
  window.addEventListener('hashchange', renderRoute);
  renderRoute();
})();
