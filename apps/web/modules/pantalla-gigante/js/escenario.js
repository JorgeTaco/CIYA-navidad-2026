(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const Sound = window.CIYA_SOUND;
  const esc = UI.escapeHtml;
  const Draw = window.CIYA_DRAW;
  const Ignite = window.CIYA_IGNITE;
  const localMode = location.origin === 'http://127.0.0.1:8080' &&
    new URLSearchParams(location.search).get('modo') === 'local';
  const stageTabs = [
    { id: 'villancicos', label: 'Villancicos' },
    { id: 'ranking', label: 'Ranking' },
    { id: 'deseos', label: 'Deseos 2027' },
    { id: 'encendido', label: 'Encendido 5 en 1' },
    { id: 'ruleta', label: 'Gran Ruleta' },
    { id: 'respaldo', label: 'Respaldo local' }
  ];
  const holly = '<svg class="stage-holly" viewBox="0 0 60 60" aria-hidden="true">' +
    '<path d="M29 30Q4 29 9 7L20 14 23 5 31 16Z" fill="#08764f"/><path d="M29 30Q38 4 56 15L48 23 57 29 43 35Z" fill="#398d59"/>' +
    '<circle cx="24" cy="34" r="6" fill="#b5233b"/><circle cx="35" cy="34" r="6" fill="#db344b"/><circle cx="29" cy="43" r="6" fill="#a51c33"/></svg>';
  const bow = '<div class="stage-divider" aria-hidden="true"><svg viewBox="0 0 50 36" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round">' +
    '<path d="M25 15C15 2 3 0 4 13S20 20 25 15ZM25 15C35 2 47 0 46 13S30 20 25 15ZM21 19L12 33 22 29 25 20M29 19L38 33 28 29 25 20"/><rect x="21" y="11" width="8" height="9" rx="2"/></svg></div>';
  const applauseIcon = '<svg class="stage-applause-icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M15 53L7 45l8-15q2-4 5-2t1 6L32 15q2-3 5-1t1 5L28 35 41 14q2-3 5-1t1 5L35 37 46 21q2-3 5-1t0 6L43 53 29 61Z"/>' +
    '<path d="M9 35L5 30 16 11q2-4 5-2t1 6L15 28M24 6l-1-5M37 7l3-6M51 9l5-4M56 18l7-1"/></svg>';

  let activeTab = 'villancicos';
  const cron = { remaining: 180, running: false, timer: null };
  const aplauso = { value: 0, db: null, stream: null, context: null, analyser: null, frame: null, data: null, spectrum: null };
  const rotacion = { timer: null, index: 0 };
  let draw = null;
  let lastDrawFrame = '';
  let lastTick = 0;

  function snow() {
    return Array.from({ length: 26 }, function (_, index) {
      const duration = 11 + index % 13;
      return '<i style="--x:' + ((index * 37 + 7) % 100) + '%;--y:' + ((index * 29 + 11) % 100) +
        '%;--size:' + (2 + index % 5) + 'px;--time:' + duration + 's;--delay:-' + (index * 7 % duration) + 's"></i>';
    }).join('');
  }

  function template() {
    return `
      <div class="section-head">
        <div><span class="kicker">Laptop + proyector · 16:9</span><h1>Consola de Pantalla Gigante</h1></div>
        <div class="row"><button class="btn small ghost" id="audio-toggle">Activar audio</button><button class="btn small" id="project-fullscreen">Proyección a pantalla completa</button></div>
      </div>
      <div id="locked" hidden><p class="empty">Esta consola requiere una cuenta de escenario.</p></div>

      <div id="panel" hidden>
        <div class="stage-tabs" role="tablist" aria-label="Actividades de Escenario">
          ${stageTabs.map(function (tab) {
            const active = tab.id === activeTab;
            return '<button class="btn small' + (active ? ' active' : '') + '" type="button" role="tab" id="tab-' + tab.id +
              '" data-tab="' + tab.id + '" aria-controls="panel-' + tab.id + '" aria-selected="' + active +
              '" tabindex="' + (active ? 0 : -1) + '">' + tab.label + '</button>';
          }).join('')}
        </div>

        <div class="stage-grid">
          <div>
            <div class="stage-screen" id="stage-screen" tabindex="0" role="region" aria-label="Vista de proyección">
              <div class="stage-snow" aria-hidden="true">${snow()}</div>
              <div class="stage-sparkles" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span><span>✧</span></div>
              <div class="stage-content" id="stage-content"></div>
            </div>
            <p class="hint" style="margin-top:0.6rem">Vista optimizada para proyector HD/Full HD. Mantén esta pestaña visible; el contenido se actualiza en tiempo real.</p>
          </div>
          <div>
            <section class="card tab-panel" id="panel-villancicos" data-panel="villancicos" role="tabpanel" aria-labelledby="tab-villancicos">
              <h2>Gestor de Villancicos</h2>
              <div class="field"><label for="vil-grupo-activo">Grupo en escenario</label><select id="vil-grupo-activo"></select></div>
              <div class="row"><button class="btn primary" id="cronometro-start">Iniciar 3:00</button><button class="btn" id="cronometro-pause">Pausar</button><button class="btn ghost" id="cronometro-reset">Reiniciar</button></div>
              <h3 style="margin-top:1.2rem">Aplausómetro</h3>
              <p class="muted" id="mic-estado">Activa el micrófono para medir el aplauso o usa el control manual.</p>
              <div class="row"><button class="btn small" id="mic-start">Activar micrófono</button><button class="btn small ghost" id="mic-stop">Detener</button></div>
              <div class="field" style="margin-top:0.8rem"><label for="aplauso-manual">Nivel manual</label><input id="aplauso-manual" type="range" min="0" max="100" value="0"></div>
              <div class="bar"><span id="aplauso-bar" style="width:0%;--bar-color:var(--green)"></span></div>
              <h3 style="margin-top:1.2rem">Calificación del jurado</h3>
              <form id="form-score">
                <div id="score-fields"></div>
                <button class="btn primary wide" type="submit">Guardar calificación</button>
              </form>
              <div id="scores-list" style="margin-top:1rem"></div>
            </section>

            <section class="card tab-panel" id="panel-ranking" data-panel="ranking" role="tabpanel" aria-labelledby="tab-ranking" hidden>
              <h2>Ranking en vivo</h2>
              <div id="ranking-detalle"></div>
              <p class="hint">Puntuación: juguete 5 pts, funda de caramelos 2 pts. Desempate: juguetes operativos y donantes únicos.</p>
            </section>

            <section class="card tab-panel" id="panel-deseos" data-panel="deseos" role="tabpanel" aria-labelledby="tab-deseos" hidden>
              <h2>Frases aprobadas</h2>
              <p class="muted">Al iniciar la rotación, se muestra una frase nueva cada 8 segundos.</p>
              <div class="row"><button class="btn small" id="deseos-play">Iniciar rotación</button><button class="btn small ghost" id="deseos-stop">Detener</button></div>
              <div id="deseos-lista" style="margin-top:1rem"></div>
            </section>

            <section class="card tab-panel" id="panel-encendido" data-panel="encendido" role="tabpanel" aria-labelledby="tab-encendido" hidden>
              <div id="encendido-root"></div>
            </section>

            <section class="card tab-panel" id="panel-ruleta" data-panel="ruleta" role="tabpanel" aria-labelledby="tab-ruleta" hidden>
              <h2>Gran Ruleta Digital</h2>
              <p class="muted">Los boletos elegibles del respaldo sellado participan. Un estudiante solo puede ganar un premio.</p>
              <div class="row between"><span>Boletos válidos</span><strong id="ruleta-boletos">0</strong></div>
              <div class="row between"><span>Participantes</span><strong id="ruleta-personas">0</strong></div>
              <div class="row between"><span>Premios entregados</span><strong id="ruleta-entregados">0</strong></div>
              <div class="field"><label for="ruleta-premio">Premio en juego</label><input id="ruleta-premio" maxlength="120" placeholder="Premio Sorpresa CIYA 2026"></div>
              <button class="btn primary wide" id="ruleta-girar" style="margin-top:0.9rem">Girar ruleta</button>
              <div id="ruleta-resultado" style="margin-top:1rem"></div>
              <div id="ruleta-historial" style="margin-top:1rem"></div>
            </section>

            <section class="card tab-panel" id="panel-respaldo" data-panel="respaldo" role="tabpanel" aria-labelledby="tab-respaldo" hidden>
              <h2>Respaldo local</h2>
              <p class="muted">Cuando Recepción selle los datos, descarga el JSON con los boletos y el marcador final de donaciones. La ruleta, el ranking y el encendido siguen funcionando sin internet.</p>
              <button class="btn primary wide" id="backup-download" disabled>Descargar Respaldo Local (JSON)</button>
              <div class="field" style="margin-top:1rem"><label for="backup-file">Restaurar desde archivo</label><input id="backup-file" type="file" accept="application/json,.json"></div>
              <button class="btn wide" id="backup-load">Cargar respaldo</button>
              <p class="hint" style="margin-top:1rem">Importa el respaldo en la consola local. Usa una sola pestaña para operar el sorteo.</p>
            </section>
          </div>
        </div>
      </div>`;
  }

  function mount() {
    document.getElementById('escenario-root').innerHTML = template();
    Ignite.mount();
  }

  function wishes() {
    return draw ? (draw.snapshot.wishes || []) : Store.get().deseos.filter(function (wish) { return wish.aprobado; });
  }

  function ranking() {
    return draw ? draw.snapshot.ranking : Store.ranking();
  }

  function activeGroup() {
    const select = document.getElementById('vil-grupo-activo');
    const state = Store.get();
    if (!select || !select.value) return state.groups[0] || null;
    return state.groups.find(function (g) { return g.id === select.value; }) || null;
  }

  function formatTime(seconds) {
    const min = Math.floor(Math.max(0, seconds) / 60).toString().padStart(2, '0');
    const sec = Math.max(0, seconds) % 60;
    return min + ':' + String(sec).padStart(2, '0');
  }

  function projectHeading(label, title, symbol, tag = 'h2') {
    return '<div class="stage-heading"><span class="stage-heading-icon">' + UI.icon(symbol) + '</span><div>' +
      '<span class="stage-eyebrow">' + esc(label) + '</span><' + tag + ' class="stage-heading-title">' + esc(title) +
      '</' + tag + '></div>' + holly + '</div>';
  }

  function drawApplause(canvas, level, spectrum) {
    if (!spectrum && canvas.dataset.level === String(level)) return;
    canvas.dataset.level = spectrum ? '' : String(level);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const center = canvas.width / 2;
    const radius = canvas.width * .35;
    const intensity = level / 100;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(center, center);
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.7;
    ctx.strokeStyle = '#e99b26';
    ctx.beginPath();
    for (let index = 0; index < 144; index++) {
      const angle = index * 2 * Math.PI / 144;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const audio = spectrum ? spectrum[Math.floor((1 - x) / 2 * (spectrum.length - 1))] / 255 : intensity;
      const wave = Math.abs(Math.sin(5 * angle) * Math.cos(3 * angle)) ** 3;
      const tip = radius * (1.017 + .075 * wave + .11 * audio * (.25 + .75 * wave));
      ctx.moveTo(radius * x, radius * y);
      ctx.lineTo(tip * x, tip * y);
    }
    ctx.stroke();

    for (let layer = 0; layer < 2; layer++) {
      ctx.beginPath();
      for (let step = 0; step <= 144; step++) {
        const angle = step * 2 * Math.PI / 144;
        const wave = Math.sin(6 * angle + layer * .6) + .45 * Math.sin(11 * angle);
        const distance = radius * (1.035 + layer * .025 + wave * (.05 + .045 * intensity));
        const x = distance * Math.cos(angle);
        const y = distance * Math.sin(angle);
        if (step === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.lineWidth = layer === 0 ? 2.2 : 1.3;
      ctx.strokeStyle = layer === 0 ? '#e89b35bf' : '#f0b74185';
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderVillancicos(screen) {
    if (!screen.firstElementChild) {
      screen.innerHTML = `<div class="stage-villancicos">
        <div class="stage-performer">
          ${projectHeading('Competencia de', 'Villancicos', 'mic', 'strong')}
          <div id="stage-performer-details"></div>
        </div>
        <div class="stage-performance">
          <canvas class="stage-applause-ring" width="640" height="640" aria-hidden="true"></canvas>
          <div class="stage-applause-center">
            ${applauseIcon}
            <div class="big-number" role="timer" aria-label="Tiempo restante"></div>
            <span class="stage-applause-label">Aplausómetro</span>
            <div class="bar" role="progressbar" aria-label="Nivel de aplausos" aria-valuemin="0" aria-valuemax="100"><span></span></div>
            <small></small>
          </div>
        </div>
      </div>`;
    }

    const group = activeGroup();
    UI.renderWhenChanged('stage-performer-details', group, function (details) {
      const integrantes = group?.integrantes?.length || 0;
      details.innerHTML = `
        <p class="stage-eyebrow">CIYA tiene talento${group ? ' · Turno ' + esc(group.orden) : ''}</p>
        <h2>${esc(group ? group.nombre : 'Esperando grupos inscritos')}</h2>
        ${bow}
        ${group ? UI.villancicoDetails(group) : ''}
        ${group ? '<p class="stage-song">' + UI.icon('music_note') + '<span>' +
          (group.cancion ? 'Obra musical: <strong>' + esc(group.cancion) + '</strong> · ' : '') +
          integrantes + (integrantes === 1 ? ' integrante' : ' integrantes') + '</span></p>' : ''}`;
      const icons = ['schedule', 'music_note', 'groups', 'dashboard'];
      details.querySelectorAll('.villancico-details dt').forEach(function (label, index) {
        label.insertAdjacentHTML('afterbegin', UI.icon(icons[index]));
      });
    });

    screen.querySelector('[role="timer"]').textContent = formatTime(cron.remaining);
    const bar = screen.querySelector('[role="progressbar"]');
    bar.firstElementChild.style.width = aplauso.value + '%';
    bar.setAttribute('aria-valuenow', Math.round(aplauso.value));
    screen.querySelector('.stage-applause-center small').textContent = aplauso.db === null
      ? 'Nivel manual ' + Math.round(aplauso.value) + ' / 100' : aplauso.db + ' dBFS';
    drawApplause(screen.querySelector('.stage-applause-ring'), aplauso.value, aplauso.spectrum);
  }

  function renderProjectedWish(screen) {
    const approved = wishes();
    const wish = approved[rotacion.index % Math.max(1, approved.length)];
    const quote = wish ? '“' + (wish.frase ?? '') + '”' : 'Esperando frases aprobadas';
    const author = wish ? [wish.nombre, wish.rol, wish.carrera].join(' · ') : 'La curaduría aprobará las frases enviadas';
    const previous = screen.querySelector('.stage-wish');
    if (previous?.firstElementChild.textContent === quote && previous.lastElementChild.textContent === author) return;

    const block = document.createElement('div');
    block.className = 'stage-wish';
    block.toggleAttribute('data-wish', Boolean(wish));
    if (wish && previous?.hasAttribute('data-wish')) block.classList.add('stage-wish-enter');
    block.innerHTML = '<p class="stage-quote"></p><p class="stage-wish-author"></p>';
    block.firstElementChild.textContent = quote;
    block.lastElementChild.textContent = author;
    if (previous) {
      previous.replaceWith(block);
    } else {
      screen.innerHTML = projectHeading('Compilando', 'Deseos 2027', 'mark_email_unread') + bow;
      screen.append(block);
    }
  }

  function renderStage() {
    const projection = document.getElementById('stage-screen');
    if (!projection) return;
    const screen = document.getElementById('stage-content');
    if (projection.dataset.view !== activeTab) {
      projection.dataset.view = activeTab;
      screen.replaceChildren();
    }
    if (activeTab === 'villancicos') {
      renderVillancicos(screen);
    } else if (activeTab === 'ranking') {
      const rows = ranking();
      const max = Math.max(1, ...rows.map(function (row) { return row.puntos; }));
      screen.innerHTML = projectHeading('Copa Solidaria Inter-Carreras', 'Ranking en vivo', 'dashboard') + '<div class="stage-ranking">' +
        rows.map(function (r) {
          return '<div class="stage-ranking-row"><div class="ranking-head"><span>' + esc(r.nombre) + '</span><strong>' + r.puntos + ' pts</strong></div>' +
            '<div class="bar"><span style="width:' + Math.round((r.puntos / max) * 100) + '%;--bar-color:' + Store.carrera(r.id).color +
            '"></span></div><small>' + r.juguetes + ' juguetes · ' + r.caramelos + ' fundas · ' + r.total + ' artículos</small></div>';
        }).join('') + (rows.length ? '' : '<p class="muted">Marcador aún no disponible.</p>') + '</div>';
    } else if (activeTab === 'deseos') {
      renderProjectedWish(screen);
    } else if (activeTab === 'encendido') {
      const estado = Ignite.status();
      screen.innerHTML = projectHeading('5 carreras, 1 energía', 'Encendido del Árbol CIYA 2026', 'lightbulb') +
        '<div class="stage-ignition-count big-number">' + (estado.running ? estado.count : estado.step >= 0 ? '0' : 'LISTO') + '</div>' +
        '<div class="stage-careers">' + Data.secuenciaEncendido.map(function (id, index) {
          const c = Store.carrera(id);
          const cls = index === estado.step ? 'active' : index < estado.step ? 'done' : '';
          return '<span class="stage-career ' + cls + '" style="--career-color:' + c.color + '">' + esc(c.sigla) + '</span>';
        }).join('') + '</div>';
    } else if (activeTab === 'ruleta') {
      const pending = draw && draw.current;
      const spinning = pending && pending.expiresAt === null;
      const winner = !spinning && draw && (pending || draw.lastWinner);
      screen.innerHTML = projectHeading('CIYA Navidad 2026', 'Gran Ruleta Digital', 'favorite') +
        '<div class="wheel-wrap"><div class="wheel-pointer"></div><div class="wheel' + (spinning ? ' spinning' : '') + '"></div></div>' +
        (winner ? '<h3 class="stage-winner">' + esc(winner.nombre) + '</h3>' : '') +
        '<p class="muted">' + (winner ? esc(winner.number) + (pending ? ' · Preséntate: ' +
          Math.max(0, Math.ceil((pending.expiresAt - Date.now()) / 1000)) + ' s' : '') :
          spinning ? 'Girando…' : 'Listo para el siguiente giro') + '</p>';
    } else {
      screen.innerHTML = projectHeading('Respaldo local', 'Modo contingencia', 'dashboard') + bow +
        '<p class="stage-backup-note">' + (draw ? 'Respaldo cargado. Ranking y sorteo disponibles sin red.' :
          'Descarga el JSON cuando Recepción selle los datos.') + '</p>';
    }
  }

  function renderScoreFields() {
    const container = document.getElementById('score-fields');
    container.innerHTML = Data.criteriosVillancicos.map(function (c) {
      return '<div class="field"><label for="score-' + c.id + '">' + esc(c.nombre) + ' (0–' + c.peso + ')</label>' +
        '<input id="score-' + c.id + '" type="number" inputmode="numeric" min="0" max="' + c.peso + '" value="0" data-peso="' + c.peso + '" required></div>';
    }).join('') + '<p><strong>Total: <span id="score-total">0</span> / 100</strong></p>';
    container.querySelectorAll('input').forEach(function (input) {
      UI.bindIntegerInput(input);
      input.addEventListener('input', updateScoreTotal);
    });
  }

  function updateScoreTotal() {
    const total = Data.criteriosVillancicos.reduce(function (sum, c) {
      return sum + Number(document.getElementById('score-' + c.id).value || 0);
    }, 0);
    document.getElementById('score-total').textContent = total;
  }

  function startCronometro() {
    if (cron.running || !cron.remaining) return;
    cron.running = true;
    Sound.enable();
    cron.timer = setInterval(function () {
      cron.remaining -= 1;
      if (cron.remaining <= 0) {
        cron.remaining = 0;
        stopCronometro();
        Sound.go();
        UI.toast('Tiempo de presentación agotado');
      }
      renderStage();
    }, 1000);
    renderStage();
  }

  function stopCronometro() {
    cron.running = false;
    clearInterval(cron.timer);
    cron.timer = null;
    renderStage();
  }

  function resetCronometro() {
    stopCronometro();
    cron.remaining = 180;
    renderStage();
  }

  function stopMic() {
    if (aplauso.frame) cancelAnimationFrame(aplauso.frame);
    if (aplauso.stream) aplauso.stream.getTracks().forEach(function (track) { track.stop(); });
    if (aplauso.context) aplauso.context.close().catch(function () {});
    aplauso.frame = null;
    aplauso.stream = null;
    aplauso.context = null;
    aplauso.analyser = null;
    aplauso.spectrum = null;
    aplauso.value = 0;
    aplauso.db = null;
    document.getElementById('mic-estado').textContent = 'Micrófono detenido. Usa el control manual.';
    renderStage();
  }

  async function startMic() {
    if (aplauso.stream) stopMic();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      UI.toast('Este navegador no expone micrófono; usa el control manual', 'bad');
      return;
    }
    try {
      aplauso.stream = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false } });
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      aplauso.context = new AudioContextClass();
      const source = aplauso.context.createMediaStreamSource(aplauso.stream);
      aplauso.analyser = aplauso.context.createAnalyser();
      aplauso.analyser.fftSize = 256;
      aplauso.data = new Uint8Array(aplauso.analyser.fftSize);
      aplauso.spectrum = new Uint8Array(aplauso.analyser.frequencyBinCount);
      source.connect(aplauso.analyser);
      document.getElementById('mic-estado').textContent = 'Micrófono activo: nivel relativo en dBFS.';
      let lastRender = 0;
      const loop = function (now) {
        aplauso.analyser.getByteTimeDomainData(aplauso.data);
        let sum = 0;
        for (let i = 0; i < aplauso.data.length; i++) {
          const value = (aplauso.data[i] - 128) / 128;
          sum += value * value;
        }
        const rms = Math.sqrt(sum / aplauso.data.length);
        aplauso.db = rms > 0 ? Math.max(-60, Math.round(20 * Math.log10(rms))) : -60;
        aplauso.value = (aplauso.db + 60) / 60 * 100;
        document.getElementById('aplauso-manual').value = aplauso.value;
        document.getElementById('aplauso-bar').style.width = aplauso.value + '%';
        if (activeTab === 'villancicos' && now - lastRender > 90) {
          lastRender = now;
          aplauso.analyser.getByteFrequencyData(aplauso.spectrum);
          renderStage();
        }
        aplauso.frame = requestAnimationFrame(loop);
      };
      aplauso.frame = requestAnimationFrame(loop);
    } catch (error) {
      stopMic();
      UI.toast('No se pudo activar el micrófono: ' + error.message, 'bad');
    }
  }

  function startRotation() {
    const aprobados = wishes();
    if (!aprobados.length) return UI.toast('No hay frases aprobadas todavía', 'bad');
    if (rotacion.timer) clearInterval(rotacion.timer);
    rotacion.index = 0;
    renderStage();
    rotacion.timer = setInterval(function () {
      rotacion.index += 1;
      renderStage();
    }, 8000);
  }

  function stopRotation() {
    clearInterval(rotacion.timer);
    rotacion.timer = null;
  }

  function updateDraw() {
    if (!draw) return;
    const now = Date.now();
    if (!document.hidden && activeTab === 'ruleta') draw = Draw.reveal(draw, now);
    if (draw.current && draw.current.expiresAt !== null && now >= draw.current.expiresAt) {
      draw = Draw.finish(draw, 'sin comparecencia', now);
    }
    if (draw.retry) draw = Draw.start(draw, now);
    const pending = draw.current;
    const spinning = pending && pending.expiresAt === null;
    const frame = pending ? pending.number + ':' + (spinning ? 'spin' : Math.ceil((pending.expiresAt - now) / 1000)) :
      'ready:' + draw.history.length;
    if (spinning && now - lastTick > 200) {
      lastTick = now;
      Sound.tick();
    }
    if (lastDrawFrame !== frame) {
      if (pending && !spinning && lastDrawFrame.endsWith(':spin')) Sound.success();
      lastDrawFrame = frame;
      renderRuleta();
      if (activeTab === 'ruleta') renderStage();
    }
  }

  function drawSafely(action) {
    try { action(); }
    catch (error) {
      document.getElementById('ruleta-girar').disabled = true;
      UI.toast('Sorteo detenido: ' + error.message, 'bad');
      return false;
    }
    return true;
  }

  function spin() {
    if (!draw || draw.current) return;
    if (!Draw.eligible(draw).length) return UI.toast('No quedan boletos elegibles.', 'warn');
    Sound.enable();
    drawSafely(function () {
      const prize = document.getElementById('ruleta-premio').value.trim();
      draw = Draw.start(draw, Date.now(), prize);
      updateDraw();
    });
  }

  function renderRuleta() {
    const eligible = Draw.eligible(draw);
    const pending = draw && draw.current;
    const spinning = pending && pending.expiresAt === null;
    const history = draw ? draw.history : [];
    const prize = document.getElementById('ruleta-premio');
    prize.disabled = !draw || Boolean(pending);
    if (pending) prize.value = pending.premio || '';
    document.getElementById('ruleta-girar').disabled = !draw || Boolean(pending) || !eligible.length;
    document.getElementById('ruleta-boletos').textContent = eligible.length;
    document.getElementById('ruleta-personas').textContent = new Set(eligible.map(function (ticket) { return ticket.person; })).size;
    document.getElementById('ruleta-entregados').textContent = history.filter(function (record) { return record.estado === 'entregado'; }).length;
    const result = document.getElementById('ruleta-resultado');
    if (pending && !spinning) {
      result.innerHTML = '<p><strong>' + esc(pending.nombre) + '</strong> · ' + esc(pending.number) + '</p>' +
        '<p>' + Math.max(0, Math.ceil((pending.expiresAt - Date.now()) / 1000)) + ' segundos para presentarse</p>' +
        '<div class="row"><button class="btn primary small" id="premio-entregado">Premio entregado</button>' +
        '<button class="btn danger small" id="premio-ausente">Ausente · volver a girar</button></div>';
      [['premio-entregado', 'entregado'], ['premio-ausente', 'ausente']].forEach(function ([id, status]) {
        document.getElementById(id).onclick = function () {
          drawSafely(function () {
            draw = Draw.finish(draw, status, Date.now());
            updateDraw();
          });
        };
      });
    } else {
      result.textContent = !draw ? 'Carga el respaldo sellado en la consola local.' :
        spinning ? 'Girando…' : eligible.length ? 'Listo para girar.' : 'No quedan boletos elegibles.';
    }
    document.getElementById('ruleta-historial').innerHTML = UI.table(['Estudiante', 'Boleto', 'Premio', 'Estado', 'Fecha'], history.map(function (record) {
      return [esc(record.nombre), esc(record.number), esc(record.premio), esc(record.estado), esc(UI.dateTime(record.creado))];
    }));
  }

  function render(state) {
    const select = document.getElementById('vil-grupo-activo');
    const previous = select.value;
    select.innerHTML = state.groups.length ? state.groups.slice().sort(function (a, b) { return a.orden - b.orden; }).map(function (g) {
      return '<option value="' + esc(g.id) + '">' + g.orden + '. ' + esc(g.nombre) + '</option>';
    }).join('') : '<option value="">Sin grupos inscritos</option>';
    if (previous && state.groups.some(function (g) { return g.id === previous; })) select.value = previous;

    document.getElementById('scores-list').innerHTML = UI.table(['Grupo', 'Total', 'Aplauso'], state.scores.map(function (s) {
      const group = state.groups.find(function (g) { return g.id === s.grupoId; });
      return [esc(group ? group.nombre : 'Grupo'), Number(s.total) + '/100', Number(s.aplauso)];
    }));

    UI.renderRanking('ranking-detalle', ranking());
    document.getElementById('deseos-lista').innerHTML = wishes().map(function (wish) {
      return '<blockquote>“' + esc(wish.frase) + '” — ' + esc(wish.nombre) + '</blockquote>';
    }).join('') || '<p class="empty">Sin frases aprobadas.</p>';
    document.getElementById('backup-download').disabled = !state.snapshot && !draw;

    renderRuleta();
    Ignite.renderSequence();
    renderStage();
  }

  function setupStageTabs() {
    const tabList = document.querySelector('.stage-tabs');
    const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));

    function activate(tab) {
      activeTab = tab.dataset.tab;
      tabs.forEach(function (button) {
        const active = button === tab;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
        button.tabIndex = active ? 0 : -1;
        document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
      });
      renderStage();
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () { activate(tab); });
    });
    tabList.addEventListener('keydown', function (event) {
      const index = tabs.indexOf(event.target);
      if (index === -1) return;

      let next;
      switch (event.key) {
        case 'ArrowLeft': next = (index - 1 + tabs.length) % tabs.length; break;
        case 'ArrowRight': next = (index + 1) % tabs.length; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }

      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  }

  function setup() {
    renderScoreFields();
    Ignite.renderSequence();
    setupStageTabs();

    document.getElementById('audio-toggle').addEventListener('click', async function () {
      if (await Sound.enable()) UI.toast('Audio del navegador habilitado');
      else UI.toast('El navegador no pudo activar el audio.', 'warn');
    });
    document.getElementById('cronometro-start').addEventListener('click', startCronometro);
    document.getElementById('cronometro-pause').addEventListener('click', stopCronometro);
    document.getElementById('cronometro-reset').addEventListener('click', resetCronometro);
    document.getElementById('mic-start').addEventListener('click', startMic);
    document.getElementById('mic-stop').addEventListener('click', stopMic);
    document.getElementById('aplauso-manual').addEventListener('input', function (event) {
      const value = Number(event.target.value);
      if (aplauso.stream) stopMic();
      event.target.value = value;
      aplauso.value = value;
      document.getElementById('aplauso-bar').style.width = aplauso.value + '%';
      renderStage();
    });
    document.getElementById('vil-grupo-activo').addEventListener('change', renderStage);

    document.getElementById('form-score').addEventListener('submit', function (event) {
      event.preventDefault();
      const group = activeGroup();
      if (!group || localMode) return UI.toast('Selecciona un grupo en la consola conectada.', 'warn');
      const criterios = {};
      Data.criteriosVillancicos.forEach(function (criterion) {
        criterios[criterion.id] = Number(document.getElementById('score-' + criterion.id).value);
      });
      UI.submit(event, 'score', { subject: group.id, criterios }, true,
        function () { UI.toast('Puntaje guardado.'); });
    });

    document.getElementById('deseos-play').addEventListener('click', startRotation);
    document.getElementById('deseos-stop').addEventListener('click', stopRotation);
    Ignite.setup();
    document.getElementById('project-fullscreen').onclick = async function () {
      const screen = document.getElementById('stage-screen');
      try {
        if (screen.requestFullscreen) await screen.requestFullscreen();
        screen.focus();
      } catch {
        UI.toast('Usa el modo de pantalla completa del navegador.', 'warn');
      }
    };
    document.getElementById('ruleta-girar').addEventListener('click', spin);

    document.getElementById('backup-download').onclick = function () {
      const snapshot = (draw && draw.snapshot) || Store.get().snapshot;
      if (!snapshot) return UI.toast('Recepción debe sellar los datos para generar el respaldo.', 'warn');
      UI.download('ciya2026-escenario-v2.json', JSON.stringify(snapshot, null, 2));
    };
    document.getElementById('backup-load').onclick = async function () {
      const file = document.getElementById('backup-file').files[0];
      if (!file) return UI.toast('Selecciona un archivo JSON.', 'warn');
      try {
        draw = Draw.install(JSON.parse(await file.text()), draw);
        render(Store.get());
        updateDraw();
        UI.toast('Respaldo validado. Ranking y sorteo disponibles sin red.');
      } catch (error) {
        UI.toast(error.message, 'bad');
      }
    };
  }

  function claimLocalConsole() {
    return new Promise(function (resolve, reject) {
      navigator.locks.request('ciya-escenario-local', { ifAvailable: true }, function (lock) {
        resolve(Boolean(lock));
        if (lock) return new Promise(function () {});
      }).catch(reject);
    });
  }

  async function init() {
    mount();
    if (!localMode && !Store.configured()) {
      location.replace('index.html');
      return;
    }
    if (localMode && (!navigator.locks || !await claimLocalConsole().catch(function () { return false; }))) {
      const locked = document.getElementById('locked');
      locked.textContent = 'La consola local requiere Chrome o Edge y una sola pestaña activa.';
      locked.hidden = false;
      return;
    }
    if (!localMode && !await UI.requireAccount('escenario', 'Consola de escenario')) {
      document.getElementById('locked').hidden = false;
      return;
    }
    document.getElementById('panel').hidden = false;
    document.getElementById('backup-load').disabled = !localMode;
    document.getElementById('backup-file').disabled = !localMode;
    document.getElementById('sync-status').textContent = localMode ? 'Escenario local' : 'Conectando';
    UI.initNav('escenario', { local: localMode });
    if (localMode) {
      const form = document.getElementById('form-score');
      form.querySelector('[type=submit]').disabled = true;
      drawSafely(function () { draw = Draw.load(); });
      const timer = setInterval(function () {
        if (!drawSafely(updateDraw)) clearInterval(timer);
      }, 250);
    } else {
      await Store.init('escenario');
    }
    setup();
    Store.subscribe(render);
  }

  window.CIYA_STAGE_RENDER = renderStage;
  window.CIYA_STAGE = { mount: mount, init: init };
  init();
})();
