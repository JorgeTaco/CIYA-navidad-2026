(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const Sound = window.CIYA_SOUND;
  const esc = UI.escapeHtml;
  const Draw = window.CIYA_DRAW;
  const Wheel = window.CIYA_WHEEL;
  const Ignite = window.CIYA_IGNITE;
  const localMode = location.origin === 'http://127.0.0.1:8080' &&
    new URLSearchParams(location.search).get('modo') === 'local';
  const stageTabs = [
    { id: 'villancicos', label: 'Villancicos', panels: 'panel-villancicos panel-villancicos-calificaciones' },
    { id: 'ranking', label: 'Copa Solidaria' },
    { id: 'encendido', label: 'Encendido 5 en 1' },
    { id: 'ruleta', label: 'Gran Ruleta', panels: 'panel-ruleta' + (localMode ? '' : ' panel-ruleta-cierre') + ' panel-ruleta-tabla' },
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

  const donationViews = {
    totals: 'Aportes por carrera',
    chart: 'Gráfico de donaciones',
    course: 'Curso con mayor aporte'
  };
  let activeTab = 'villancicos';
  let activeDonationView = 'totals';
  const cron = { remaining: 180, running: false, timer: null };
  const lastSeconds = 10;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applausePeakPrefix = 'ciya2026:aplauso:pico:';
  const applausePeaks = new Map();
  const aplauso = {
    value: 0, db: null, phase: 0, request: null, stream: null, context: null, analyser: null, spectrum: null, frame: null
  };
  const draws = { recepcion: null, manual: null };
  const prizeDrafts = { recepcion: '', manual: '' };
  const drawPreferenceKey = 'ciya2026:ruleta:fuente';
  const prizeDraftKey = 'ciya2026:ruleta:premio:';
  let drawSource = 'recepcion';
  let drawTimer = null;
  let officialRequest = false;
  let changingReception = false;
  let backupLoaded = false;
  let nextOfficialAdvance = 0;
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
        <div class="row"><button class="btn small" id="project-fullscreen">Proyección a pantalla completa</button></div>
      </div>
      <div id="locked" hidden><p class="empty">Esta consola requiere una cuenta de escenario.</p></div>

      <div id="panel" hidden>
        <div class="stage-tabs" role="tablist" aria-label="Actividades de Escenario">
          ${stageTabs.map(function (tab) {
            const active = tab.id === activeTab;
            return '<button class="btn small' + (active ? ' active' : '') + '" type="button" role="tab" id="tab-' + tab.id +
              '" data-tab="' + tab.id + '" aria-controls="' + (tab.panels || 'panel-' + tab.id) + '" aria-selected="' + active +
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
          </div>
          <div>
            <section class="card tab-panel" id="panel-villancicos" data-panel="villancicos" role="tabpanel" aria-labelledby="tab-villancicos">
              <h2>Gestor de Villancicos</h2>
              <div class="field"><label for="vil-grupo-activo">Grupo en escenario</label><select id="vil-grupo-activo"></select></div>
              <section class="stage-timer-controls" aria-labelledby="stage-timer-title">
                <h3 id="stage-timer-title">Cronómetro</h3>
                <div class="stage-timer-actions">
                  <button type="button" class="btn primary" id="cronometro-start">Iniciar 3:00</button>
                  <button type="button" class="btn" id="cronometro-pause">Pausar</button>
                  <button type="button" class="btn ghost" id="cronometro-reset">Reiniciar</button>
                </div>
              </section>
              <h3 style="margin-top:1.2rem">Aplausómetro</h3>
              <p class="muted" id="mic-estado">Activa el micrófono para medir el aplauso o usa el control manual.</p>
              <div class="row"><button class="btn small" id="mic-start">Activar micrófono</button><button class="btn small ghost" id="mic-stop">Detener</button></div>
              <div class="field" style="margin-top:0.8rem"><label for="aplauso-manual">Nivel manual</label><input id="aplauso-manual" type="range" min="0" max="100" value="0"></div>
              <div class="bar"><span id="aplauso-bar" style="width:0%;--bar-color:var(--green)"></span></div>
            </section>

            <section class="card tab-panel" id="panel-ranking" data-panel="ranking" role="tabpanel" aria-labelledby="tab-ranking" hidden>
              <h2>Copa Solidaria</h2>
              <div class="field">
                <label for="stage-donation-view">Reporte en pantalla</label>
                <select id="stage-donation-view">
                  ${Object.entries(donationViews).map(function ([id, title]) {
                    return '<option value="' + id + '">' + esc(title) + '</option>';
                  }).join('')}
                </select>
              </div>
              <div class="stage-donation-operator" id="ranking-detalle"></div>
            </section>

            <section class="card tab-panel" id="panel-encendido" data-panel="encendido" role="tabpanel" aria-labelledby="tab-encendido" hidden>
              <div id="encendido-root"></div>
            </section>

            <section class="card tab-panel" id="panel-ruleta" data-panel="ruleta" role="tabpanel" aria-labelledby="tab-ruleta" hidden>
              <h2>Gran Ruleta Digital</h2>
              <div class="field">
                <label for="ruleta-fuente">Origen de los participantes</label>
                <select id="ruleta-fuente">
                  <option value="recepcion">Boletos de Recepción</option>
                  <option value="manual">Lista manual</option>
                </select>
              </div>
              <div id="ruleta-recepcion">
                <p class="hint" id="ruleta-recepcion-ayuda" role="status"></p>
                ${localMode ? '<button type="button" class="btn ghost small" id="ruleta-abrir-respaldo">Ir a cargar respaldo</button>' : ''}
              </div>
              <div id="ruleta-manual" hidden>
                <form id="ruleta-participante">
                  <div class="field">
                    <label for="ruleta-nombre">Nombre del participante</label>
                    <input id="ruleta-nombre" required maxlength="120" autocomplete="off" aria-describedby="ruleta-nombre-error">
                  </div>
                  <button class="btn small" id="ruleta-agregar" type="submit">Agregar participante</button>
                  <p class="pin-error" id="ruleta-nombre-error" role="alert" hidden></p>
                </form>
                <ul class="wheel-participants" id="ruleta-lista" aria-label="Participantes de la lista manual"></ul>
              </div>
              <div class="row between"><span>Boletos válidos</span><strong id="ruleta-boletos">0</strong></div>
              <div class="row between"><span>Participantes</span><strong id="ruleta-personas">0</strong></div>
              <div class="row between"><span>Premios entregados</span><strong id="ruleta-entregados">0</strong></div>
              <div class="field"><label for="ruleta-premio">Premio en juego</label><input id="ruleta-premio" maxlength="120" placeholder="Premio Sorpresa CIYA 2026"></div>
              <button class="btn primary wide" id="ruleta-girar" style="margin-top:0.9rem">Girar ruleta</button>
              <button class="btn danger wide" id="ruleta-limpiar" style="margin-top:0.6rem">Limpiar datos</button>
              <div id="ruleta-resultado" style="margin-top:1rem"></div>
            </section>

            <section class="card tab-panel" id="panel-respaldo" data-panel="respaldo" role="tabpanel" aria-labelledby="tab-respaldo" hidden>
              <h2>Respaldo local</h2>
              <p class="muted">El JSON del cierre permite preparar la ruleta y el ranking para una contingencia sin internet.</p>
              <button class="btn primary wide" id="backup-download" disabled>Descargar Respaldo Local (JSON)</button>
              <div class="field" style="margin-top:1rem"><label for="backup-file">Restaurar desde archivo</label><input id="backup-file" type="file" accept="application/json,.json"></div>
              <button class="btn wide" id="backup-load">Cargar respaldo</button>
              <p class="hint" style="margin-top:1rem">Descarga el JSON del cierre y selecciónalo aquí para validarlo y cargarlo, incluso con conexión. Mientras esté cargado, la ruleta funciona con ese archivo; recarga la página para volver al sorteo conectado.</p>
            </section>
          </div>
        </div>
        <div class="grid tab-panel stage-wide-panel" id="panel-villancicos-calificaciones" data-panel="villancicos" role="tabpanel" aria-labelledby="tab-villancicos">
          <section class="card" aria-labelledby="stage-jury-title">
            <h2 id="stage-jury-title">Calificación del jurado</h2>
            <form id="form-score">
              <fieldset class="grid cols-2 stage-score-fields" id="score-fields" aria-labelledby="stage-jury-title"></fieldset>
              <div class="row between">
                <strong>Total: <output id="score-total" aria-label="Puntaje total">0</output> / 100</strong>
                <button class="btn primary" type="submit">Guardar calificación</button>
              </div>
            </form>
          </section>
          <section class="card" aria-labelledby="stage-scores-title">
            <h2 id="stage-scores-title">Clasificación de villancicos</h2>
            <div id="scores-list"></div>
          </section>
        </div>
        ${localMode ? '' : `
          <div class="tab-panel" id="panel-ruleta-cierre" data-panel="ruleta" role="tabpanel" aria-labelledby="tab-ruleta" hidden>
            <section class="card stage-wide-panel stage-reception-closure" id="ruleta-cierre" aria-labelledby="ruleta-cierre-title">
              <h2 id="ruleta-cierre-title">Cierre de recepción</h2>
              <p class="muted" id="estado-cierre" role="status"></p>
              <button class="btn danger" id="btn-cerrar" type="button" disabled>Marcar cierre de recepción</button>
              <button class="btn primary" id="btn-abrir" type="button" hidden disabled>Abrir recepción</button>
            </section>
          </div>`}
        <section class="card tab-panel stage-wide-panel" id="panel-ruleta-tabla" data-panel="ruleta" role="tabpanel" aria-labelledby="tab-ruleta" hidden>
          <div class="row between">
            <h2>Participantes y premios</h2>
            <span class="muted">Historial de la ruleta</span>
          </div>
          <div id="ruleta-historial"></div>
        </section>
      </div>`;
  }

  function mount() {
    document.getElementById('escenario-root').innerHTML = template();
    Ignite.mount();
  }

  function renderDonationView(id) {
    const backup = (localMode || backupLoaded) ? draws.recepcion?.snapshot : null;
    let data;
    if (activeDonationView === 'course') {
      data = backup ? backup.topDonationCourses : Store.get().topDonationCourses;
    } else {
      data = backup ? backup.ranking.map(function (row) {
        return { ...row, nombre: Store.carrera(row.id).nombre };
      }) : Store.ranking();
    }
    UI.renderWhenChanged(id, [activeDonationView, data], function (element) {
      if (activeDonationView === 'chart') UI.renderDonationReport(element, data);
      else if (activeDonationView === 'course') UI.renderTopDonationCourses(element, data);
      else UI.renderRanking(id, data);
    });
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

  function readPeak(groupId) {
    try {
      const stored = localStorage.getItem(applausePeakPrefix + groupId);
      const db = stored?.trim() ? Number(stored) : NaN;
      if (Number.isInteger(db) && db <= 0) return db;
    } catch {}
    return null;
  }

  function peakForGroup(groupId) {
    if (!groupId) return null;
    if (!applausePeaks.has(groupId)) applausePeaks.set(groupId, readPeak(groupId));
    return applausePeaks.get(groupId);
  }

  function recordPeak(groupId, db) {
    if (!groupId || db === null || db <= (peakForGroup(groupId) ?? -Infinity)) return;
    const saved = readPeak(groupId);
    const peak = Math.max(db, saved ?? -Infinity);
    applausePeaks.set(groupId, peak);
    if (peak === saved) return;
    try { localStorage.setItem(applausePeakPrefix + groupId, String(peak)); } catch {}
  }

  function drawApplause(canvas, level, spectrum, phase) {
    if (!spectrum && canvas.dataset.level === String(level)) return;
    canvas.dataset.level = spectrum ? '' : String(level);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const center = canvas.width / 2;
    const radius = canvas.width * .35;
    const intensity = level / 100;
    function energyAt(x) {
      if (!spectrum) return intensity;
      const band = Math.floor((1 - x) / 2 * (spectrum.length - 1));
      return intensity * (.4 + .6 * spectrum[band] / 255);
    }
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
      const audio = energyAt(x);
      const wave = Math.abs(Math.sin(5 * angle + phase) * Math.cos(3 * angle - phase)) ** 3;
      const tip = radius * (1.017 + .042 * wave + .17 * audio * (.35 + .65 * wave));
      ctx.moveTo(radius * x, radius * y);
      ctx.lineTo(tip * x, tip * y);
    }
    ctx.stroke();

    for (let layer = 0; layer < 2; layer++) {
      ctx.beginPath();
      for (let step = 0; step <= 144; step++) {
        const angle = step * 2 * Math.PI / 144;
        const cosine = Math.cos(angle);
        const wave = Math.sin(6 * angle + phase + layer * .7) + .45 * Math.sin(11 * angle - phase);
        const energy = energyAt(cosine);
        const distance = radius * (1.037 + layer * .025 + energy * .1 + wave * (.023 + .115 * energy));
        const x = distance * cosine;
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

  function renderApplauseMeter(screen, groupId) {
    const peak = peakForGroup(groupId);
    const peakLabel = screen.querySelector('.stage-applause-peak strong');
    const peakText = peak === null ? 'Sin medición' : peak + ' dBFS';
    if (peakLabel.textContent !== peakText) peakLabel.textContent = peakText;

    const bar = screen.querySelector('[role="progressbar"]');
    bar.firstElementChild.style.width = aplauso.value + '%';
    bar.setAttribute('aria-valuenow', Math.round(aplauso.value));
    screen.querySelector('.stage-applause-center small').textContent = aplauso.analyser
      ? aplauso.db === null ? 'Sin señal' : aplauso.db + ' dBFS'
      : 'Nivel manual ' + Math.round(aplauso.value) + ' / 100';
    drawApplause(screen.querySelector('.stage-applause-ring'), aplauso.value, aplauso.spectrum, aplauso.phase);
  }

  function renderVillancicos(screen) {
    if (!screen.firstElementChild) {
      screen.innerHTML = `<div class="stage-villancicos">
        <div class="stage-performer">
          ${projectHeading('Competencia de', 'Villancicos', 'mic', 'strong')}
          <div id="stage-performer-details"></div>
        </div>
        <div class="stage-meter">
          <p class="stage-applause-peak">Pico del grupo <strong></strong></p>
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

    const timer = screen.querySelector('[role="timer"]');
    const isUrgent = cron.remaining <= lastSeconds;
    timer.textContent = formatTime(cron.remaining);
    timer.classList.toggle('is-urgent', isUrgent);
    timer.classList.toggle('is-pulsing', isUrgent && cron.running && cron.remaining > 0);
    renderApplauseMeter(screen, group?.id);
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
      if (!screen.firstElementChild || screen.dataset.donationView !== activeDonationView) {
        screen.dataset.donationView = activeDonationView;
        const reportClass = activeDonationView === 'totals' ? 'stage-ranking' : 'stage-donation-projection';
        screen.innerHTML = projectHeading('Copa Solidaria Inter-Carreras', donationViews[activeDonationView], 'dashboard') +
          '<div class="' + reportClass + '" id="ranking-proyeccion"></div>';
      }
      renderDonationView('ranking-proyeccion');
    } else if (activeTab === 'encendido') {
      const estado = Ignite.status();
      const cerrado = !estado.running && estado.step >= 0;
      const lema = estado.running ? estado.count : cerrado ? '¡ENCENDAMOS EL ÁRBOL!' : 'LISTO';
      screen.innerHTML = projectHeading('5 carreras, 1 energía', 'Encendido del Árbol CIYA 2026', 'lightbulb') +
        '<div class="stage-ignition-count big-number' + (cerrado ? ' is-message' : '') + '">' + esc(lema) + '</div>' +
        '<div class="stage-careers">' + Data.secuenciaEncendido.map(function (id, index) {
          const c = Store.carrera(id);
          const cls = index === estado.step ? 'active' : index < estado.step ? 'done' : '';
          return '<span class="stage-career ' + cls + '" style="--career-color:' + c.color + '">' + esc(c.sigla) + '</span>';
        }).join('') + '</div>';
    } else if (activeTab === 'ruleta') {
      if (!screen.firstElementChild) {
        screen.innerHTML = projectHeading('CIYA Navidad 2026', 'Gran Ruleta Digital', 'favorite') +
          '<div class="stage-wheel-projection"></div>';
      }
      screen.querySelector('.stage-eyebrow').textContent = drawSource === 'manual' ? 'Lista manual' : 'CIYA Navidad 2026';
      const draw = draws[drawSource];
      Wheel.render(screen.querySelector('.stage-wheel-projection'), draw, {
        spin,
        finishPrize,
        canSpin: !document.getElementById('ruleta-girar').disabled,
        canFinishPrize: canFinishPrize(draw?.current),
        officialMessage: connectedOfficial() ? document.getElementById('ruleta-recepcion-ayuda').textContent : null
      });
    } else {
      screen.innerHTML = projectHeading('Respaldo local', 'Modo contingencia', 'dashboard') + bow +
        '<p class="stage-backup-note">' + ((localMode || backupLoaded) && draws.recepcion ? 'Respaldo cargado. Ranking y sorteo disponibles sin red.' :
          officialSnapshot() ? 'Respaldo del cierre disponible para descarga.' :
          'Descarga el JSON cuando Recepción selle los datos.') + '</p>';
    }
  }

  function renderScoreFields() {
    const container = document.getElementById('score-fields');
    container.innerHTML = Data.criteriosVillancicos.map(function (c) {
      const id = 'score-' + c.id;
      return `<div class="field">
        <label for="${id}">${esc(c.nombre)} (0–${c.peso})</label>
        <input id="${id}" type="number" inputmode="numeric" min="0" max="${c.peso}" step="1" aria-describedby="${id}-error" required>
        <p class="pin-error" id="${id}-error" role="alert" hidden></p>
      </div>`;
    }).join('');
    container.querySelectorAll('input').forEach(function (input) {
      const error = document.getElementById(input.id + '-error');
      UI.bindIntegerInput(input);
      function validateScore(event) {
        if (event.isComposing) return;
        const outOfRange = input.validity.rangeOverflow;
        if (outOfRange) input.value = '';
        error.hidden = !outOfRange;
        error.textContent = outOfRange ? 'Ingresa un puntaje entre 0 y ' + input.max + '.' : '';
        input.setAttribute('aria-invalid', String(outOfRange));
        updateScoreTotal();
      }
      input.addEventListener('input', validateScore);
      input.addEventListener('compositionend', validateScore);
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
    aplauso.request = null;
    if (aplauso.frame) cancelAnimationFrame(aplauso.frame);
    if (aplauso.stream) aplauso.stream.getTracks().forEach(function (track) { track.stop(); });
    if (aplauso.context) aplauso.context.close().catch(function () {});
    aplauso.frame = null;
    aplauso.stream = null;
    aplauso.context = null;
    aplauso.analyser = null;
    aplauso.spectrum = null;
    aplauso.phase = 0;
    aplauso.value = 0;
    aplauso.db = null;
    document.getElementById('aplauso-manual').value = 0;
    document.getElementById('aplauso-bar').style.width = '0%';
    document.getElementById('mic-estado').textContent = 'Micrófono detenido. Usa el control manual.';
    renderStage();
  }

  async function startMic() {
    if (aplauso.stream) stopMic();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      UI.toast('Este navegador no expone micrófono; usa el control manual', 'bad');
      return;
    }
    const request = {};
    aplauso.request = request;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false, noiseSuppression: false, echoCancellation: false } });
      if (aplauso.request !== request) {
        stream.getTracks().forEach(function (track) { track.stop(); });
        return;
      }
      aplauso.stream = stream;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      aplauso.context = new AudioContextClass();
      const source = aplauso.context.createMediaStreamSource(aplauso.stream);
      const analyser = aplauso.context.createAnalyser();
      aplauso.analyser = analyser;
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = .55;
      const samples = new Float32Array(analyser.fftSize);
      const spectrum = new Uint8Array(analyser.frequencyBinCount);
      aplauso.spectrum = spectrum;
      source.connect(analyser);
      document.getElementById('mic-estado').textContent = 'Micrófono activo. Se guarda el pico en dBFS del grupo en pantalla.';
      const groupSelect = document.getElementById('vil-grupo-activo');
      const slider = document.getElementById('aplauso-manual');
      const operatorBar = document.getElementById('aplauso-bar');
      const screen = document.getElementById('stage-content');
      let lastRender = performance.now();
      const loop = function (now) {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += sample * sample;
        const rms = Math.sqrt(sum / samples.length);
        aplauso.db = rms > 0 ? Math.min(0, Math.round(20 * Math.log10(rms))) : null;
        aplauso.value = Math.max(0, ((aplauso.db ?? -60) + 60) / 60 * 100);

        const groupId = groupSelect.value;
        const onStage = activeTab === 'villancicos' && !document.hidden;
        if (onStage) recordPeak(groupId, aplauso.db);
        const elapsed = now - lastRender;
        if (elapsed >= (reducedMotion.matches ? 100 : 30)) {
          lastRender = now;
          slider.value = aplauso.value;
          operatorBar.style.width = aplauso.value + '%';
          if (onStage) {
            analyser.getByteFrequencyData(spectrum);
            aplauso.phase = reducedMotion.matches ? 0 :
              (aplauso.phase + Math.min(elapsed, 50) * aplauso.value / 12000) % (2 * Math.PI);
            renderApplauseMeter(screen, groupId);
          }
        }
        aplauso.frame = requestAnimationFrame(loop);
      };
      aplauso.frame = requestAnimationFrame(loop);
    } catch (error) {
      if (aplauso.request !== request) return;
      stopMic();
      UI.toast('No se pudo activar el micrófono: ' + error.message, 'bad');
    }
  }

  function updateDraw() {
    let draw = draws[drawSource];
    if (!draw) return;
    const now = Date.now();
    const visible = !document.hidden && activeTab === 'ruleta';
    if (connectedOfficial()) {
      const pending = draw.current;
      const due = pending ? now >= (pending.expiresAt ?? pending.revealAt) : draw.retry && draw.snapshot;
      if (visible && due && now >= nextOfficialAdvance) requestOfficialDraw('advance');
    } else {
      if (visible) draw = Draw.reveal(draw, now);
      if (draw.current && draw.current.expiresAt !== null && now >= draw.current.expiresAt) {
        draw = Draw.finish(draw, 'sin comparecencia', now);
      }
      if (draw.retry) draw = Draw.start(draw, now);
      draws[drawSource] = draw;
    }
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

  function connectedOfficial() {
    return !backupLoaded && !localMode && drawSource === 'recepcion';
  }

  function syncOfficialDraw(state) {
    const official = state.officialDraw;
    if (!backupLoaded && !localMode && official && official.revision >= (draws.recepcion?.revision ?? -1)) {
      draws.recepcion = { ...official, snapshot: state.snapshot };
    }
  }

  async function requestOfficialDraw(command, prize) {
    if (officialRequest || !Store.isRemote() || !draws.recepcion) return;
    officialRequest = true;
    nextOfficialAdvance = Date.now() + 500;
    renderRuleta();
    renderStage();
    try {
      const result = await Store.officialDraw(command, draws.recepcion.revision, prize);
      syncOfficialDraw(result);
    } catch (error) {
      nextOfficialAdvance = Date.now() + 3000;
      UI.toast(error.message, 'bad');
    } finally {
      officialRequest = false;
      updateDraw();
      renderRuleta();
      renderStage();
    }
  }

  function drawSafely(action) {
    try { action(); }
    catch (error) {
      document.getElementById('ruleta-girar').disabled = true;
      document.querySelectorAll('.stage-wheel-trigger, .stage-wheel-spin').forEach(function (button) {
        button.disabled = true;
      });
      UI.toast('Sorteo detenido: ' + error.message, 'bad');
      return false;
    }
    return true;
  }

  function ensureDrawTimer() {
    if (drawTimer !== null) return;
    drawTimer = setInterval(function () {
      if (!drawSafely(updateDraw)) {
        clearInterval(drawTimer);
        drawTimer = null;
      }
    }, 250);
  }

  function selectDrawSource(source) {
    drawSource = source;
    try { sessionStorage.setItem(drawPreferenceKey, source); } catch {}
    lastDrawFrame = '';
    ensureDrawTimer();
    renderRuleta();
    if (activeTab === 'ruleta') renderStage();
  }

  function officialSnapshot() {
    return draws.recepcion ? draws.recepcion.snapshot : Store.get().snapshot;
  }

  function canDownloadOfficialSnapshot() {
    return Boolean(officialSnapshot() && (backupLoaded || localMode ||
      (!draws.recepcion?.current && !draws.recepcion?.retry && !officialRequest)));
  }

  function downloadOfficialSnapshot() {
    const snapshot = officialSnapshot();
    if (!snapshot) return UI.toast('Recepción debe sellar los datos para generar el respaldo.', 'warn');
    if (!canDownloadOfficialSnapshot()) return UI.toast('Descarga el respaldo entre premios.', 'warn');
    const awarded = new Set(snapshot.awarded || []);
    for (const result of draws.recepcion?.history || []) {
      if (result.estado === 'entregado') awarded.add(result.person);
    }
    const backup = { ...snapshot };
    if (!backupLoaded && !localMode) {
      const state = Store.get();
      if (state.snapshot?.sealedAt === snapshot.sealedAt && state.topDonationCourses !== undefined) {
        backup.topDonationCourses = state.topDonationCourses;
      }
    }
    if (awarded.size) backup.awarded = [...awarded];
    UI.download('ciya2026-escenario-v2.json', JSON.stringify(backup, null, 2));
  }

  function renderOfficialInstructions(draw) {
    const hint = document.getElementById('ruleta-recepcion-ayuda');
    let message;
    if (backupLoaded) {
      message = 'Respaldo local cargado. El giro funciona sin red en esta pestaña.';
    } else if (localMode) {
      message = draw ? 'Boletos del respaldo sellado cargados.' :
        'Importa el JSON sellado de Recepción para cargar los boletos del sorteo oficial.';
    } else {
      if (!Store.isRemote()) message = 'Esperando conexión para sincronizar el sorteo oficial.';
      else if (!draw && Store.get().snapshot) message = 'El sorteo conectado requiere la migración 0019 en Supabase.';
      else if (!draw?.snapshot) message = 'Los boletos oficiales se cargarán al marcar el cierre de recepción.';
      else message = 'Boletos de Recepción cargados. Escribe el premio y pulsa Girar ruleta.';
    }
    if (hint.textContent !== message) hint.textContent = message;
  }

  function renderManualParticipants(draw, busy) {
    document.getElementById('ruleta-nombre').disabled = busy;
    document.getElementById('ruleta-agregar').disabled = busy;
    const tickets = draw?.tickets || [];
    const winners = (draw?.history || []).filter(function (result) { return result.estado === 'entregado'; })
      .map(function (result) { return result.number; });
    UI.renderWhenChanged('ruleta-lista', [tickets, winners, busy], function (list) {
      const awarded = new Set(winners);
      list.innerHTML = tickets.map(function (ticket) {
        const action = awarded.has(ticket.number) ? '<span class="badge ok">Premio entregado</span>' :
          '<button type="button" class="btn ghost small" data-remove-participant="' + esc(ticket.number) +
          '" aria-label="Quitar a ' + esc(ticket.nombre) + '"' + (busy ? ' disabled' : '') + '>Quitar</button>';
        return '<li><span>' + esc(ticket.nombre) + '</span>' + action + '</li>';
      }).join('');
    });
  }

  function renderReceptionClosure() {
    if (localMode) return;
    const state = Store.get();
    const sealed = state.sealed === true;
    const online = Store.isRemote();
    const close = document.getElementById('btn-cerrar');
    const reopen = document.getElementById('btn-abrir');
    const busy = changingReception || officialRequest;
    document.getElementById('ruleta-cierre').hidden = backupLoaded || drawSource === 'manual';
    close.hidden = sealed;
    close.disabled = sealed || !online || busy || backupLoaded;
    reopen.hidden = !sealed;
    reopen.disabled = !sealed || !state.snapshot?.sealedAt || !online || busy || backupLoaded;
    const message = changingReception ? 'Actualizando el estado de Recepción…' :
      !online ? 'Esperando conexión para consultar el cierre de Recepción.' :
      sealed ? 'Recepción está sellada. El respaldo se descarga en Respaldo local.' :
        'Recepción está abierta. Al cerrarla se cargan los boletos y se genera el respaldo del sorteo.';
    UI.renderWhenChanged('estado-cierre', message, function (element) { element.textContent = message; });
  }

  function setupReceptionClosure() {
    const close = document.getElementById('btn-cerrar');
    const reopen = document.getElementById('btn-abrir');

    async function changeReception(action, message, nextButton) {
      changingReception = true;
      renderRuleta();
      renderStage();
      let succeeded = false;
      try {
        await action();
        succeeded = true;
        UI.toast(message);
      } catch (error) {
        UI.toast(error.message, 'bad');
      } finally {
        changingReception = false;
        renderRuleta();
        renderStage();
        if (succeeded && !nextButton.disabled && nextButton.getClientRects().length) nextButton.focus();
      }
    }

    close.addEventListener('click', async function () {
      if (close.disabled) return;
      const accepted = await UI.confirm({
        title: 'Sellar la recepción',
        message: 'Se cerrará el registro y se cargarán los boletos oficiales en la ruleta.',
        accept: 'Sellar recepción',
        danger: true
      });
      if (!accepted || close.disabled) return;
      const attempt = Store.newRequestId();
      await changeReception(function () { return Store.action('seal_reception', { attempt }, true); }, 'Recepción sellada.', reopen);
    });

    reopen.addEventListener('click', async function () {
      if (reopen.disabled) return;
      const sealedAt = Store.get().snapshot.sealedAt;
      const accepted = await UI.confirm({
        title: 'Abrir Recepción',
        message: 'Se habilitarán los registros. Al cerrar de nuevo, se cargarán los boletos actualizados.',
        accept: 'Abrir recepción'
      });
      if (!accepted || reopen.disabled) return;
      await changeReception(function () { return Store.reopenReception(sealedAt); }, 'Recepción abierta. Los registros están habilitados.', close);
    });
  }

  function setupDrawControls() {
    const source = document.getElementById('ruleta-fuente');
    source.addEventListener('change', function () {
      if (officialRequest || draws[drawSource]?.current || draws[drawSource]?.retry) {
        source.value = drawSource;
        return;
      }
      selectDrawSource(source.value);
    });

    const prize = document.getElementById('ruleta-premio');
    prize.addEventListener('input', function () {
      if (prize.disabled) return;
      prizeDrafts[drawSource] = prize.value;
      try { sessionStorage.setItem(prizeDraftKey + drawSource, prize.value); } catch {}
    });

    const form = document.getElementById('ruleta-participante');
    const name = document.getElementById('ruleta-nombre');
    const nameError = document.getElementById('ruleta-nombre-error');
    name.addEventListener('input', function () { nameError.hidden = true; });
    function updateParticipants(action) {
      if (drawSource !== 'manual') return;
      try {
        draws.manual = action();
        nameError.hidden = true;
        renderRuleta();
        if (activeTab === 'ruleta') renderStage();
      } catch (error) {
        nameError.textContent = error.message;
        nameError.hidden = false;
      }
      name.focus();
    }
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      updateParticipants(function () {
        const draw = Draw.addParticipant(draws.manual, name.value);
        form.reset();
        return draw;
      });
    });
    document.getElementById('ruleta-lista').addEventListener('click', function (event) {
      const button = event.target.closest('[data-remove-participant]');
      if (button) updateParticipants(function () { return Draw.removeParticipant(draws.manual, button.dataset.removeParticipant); });
    });

    if (localMode) {
      document.getElementById('ruleta-abrir-respaldo').addEventListener('click', function () {
        document.getElementById('tab-respaldo').click();
        document.getElementById('backup-file').focus();
      });
    } else {
      setupReceptionClosure();
    }
    document.getElementById('ruleta-girar').addEventListener('click', spin);
    document.getElementById('ruleta-limpiar').addEventListener('click', cleanRuleta);
  }

  function spin() {
    const draw = draws[drawSource];
    if (!draw || draw.current || document.getElementById('ruleta-girar').disabled) return;
    if (!Draw.eligible(draw).length) return UI.toast('No quedan boletos elegibles.', 'warn');
    Sound.enable();
    const prize = document.getElementById('ruleta-premio').value.trim();
    if (connectedOfficial()) {
      requestOfficialDraw('start', prize);
      return;
    }
    drawSafely(function () {
      draws[drawSource] = Draw.start(draw, Date.now(), prize);
      ensureDrawTimer();
      updateDraw();
    });
  }

  function canFinishPrize(pending) {
    return Boolean(pending && pending.expiresAt !== null && (!connectedOfficial() || (!officialRequest && Store.isRemote())));
  }

  function finishPrize(status, pending) {
    const draw = draws[drawSource];
    const current = draw?.current;
    if (!pending || !canFinishPrize(current) || current.number !== pending.number || current.revealAt !== pending.revealAt) return;
    if (connectedOfficial()) {
      requestOfficialDraw(status === 'entregado' ? 'delivered' : 'absent');
      return;
    }
    drawSafely(function () {
      draws[drawSource] = Draw.finish(draw, status, Date.now());
      updateDraw();
    });
  }

  async function cleanRuleta() {
    if (officialRequest) return UI.toast('Espera a que termine la operación del sorteo.', 'warn');
    if (!draws[drawSource]) return UI.toast('No hay una ruleta cargada para limpiar.', 'warn');
    const accepted = await UI.confirm({
      title: 'Limpiar datos de la ruleta',
      message: 'Se limpiarán los datos de la ruleta.',
      accept: 'Limpiar datos',
      danger: true
    });
    if (!accepted) return;
    if (connectedOfficial() && Store.isRemote()) {
      await requestOfficialDraw('clean');
    } else if (!drawSafely(function () {
      draws[drawSource] = Draw.clean(draws[drawSource]);
    })) return;
    prizeDrafts[drawSource] = '';
    try { sessionStorage.removeItem(prizeDraftKey + drawSource); } catch {}
    lastDrawFrame = '';
    document.getElementById('ruleta-premio').value = '';
    renderRuleta();
    if (activeTab === 'ruleta') renderStage();
    UI.toast('Datos limpiados. Los premios entregados se conservan.');
  }

  function renderRuleta() {
    renderReceptionClosure();
    const draw = draws[drawSource];
    const eligible = Draw.eligible(draw);
    const pending = draw && draw.current;
    const spinning = pending && pending.expiresAt === null;
    const history = draw ? draw.history : [];
    const prize = document.getElementById('ruleta-premio');
    const busy = Boolean(pending || draw?.retry || (connectedOfficial() && (officialRequest || changingReception)));
    const manual = drawSource === 'manual';
    const source = document.getElementById('ruleta-fuente');
    source.value = drawSource;
    source.disabled = busy;
    document.getElementById('ruleta-recepcion').hidden = manual;
    document.getElementById('ruleta-manual').hidden = !manual;
    prize.disabled = busy;
    const prizeValue = pending ? pending.premio : prizeDrafts[drawSource];
    if (prize.value !== prizeValue) prize.value = prizeValue;
    document.getElementById('ruleta-girar').disabled = !draw || busy || !eligible.length ||
      (connectedOfficial() && (!Store.isRemote() || !draw.snapshot));
    document.getElementById('ruleta-limpiar').disabled = officialRequest;
    if (manual) renderManualParticipants(draw, busy);
    else renderOfficialInstructions(draw);
    document.getElementById('ruleta-boletos').textContent = eligible.length;
    document.getElementById('ruleta-personas').textContent = new Set(eligible.map(function (ticket) { return ticket.person; })).size;
    document.getElementById('ruleta-entregados').textContent = history.filter(function (record) { return record.estado === 'entregado'; }).length;
    document.getElementById('backup-download').disabled = !canDownloadOfficialSnapshot();
    if (pending && !spinning) {
      UI.renderWhenChanged('ruleta-resultado', [drawSource, pending.number, pending.revealAt], function (result) {
        result.innerHTML = '<p><strong>' + esc(pending.nombre) + '</strong> · ' + esc(pending.number) + '</p>' +
          '<p>Premio en juego · ' + esc(pending.premio) + '</p><p id="ruleta-comparecencia"></p>' +
          '<div class="row"><button class="btn primary small" id="premio-entregado">Premio entregado</button>' +
          '<button class="btn danger small" id="premio-ausente">Ausente · volver a girar</button></div>';
        [['premio-entregado', 'entregado'], ['premio-ausente', 'ausente']].forEach(function ([id, status]) {
          document.getElementById(id).onclick = function () { finishPrize(status, pending); };
        });
      });
      const seconds = Math.max(0, Math.ceil((pending.expiresAt - Date.now()) / 1000));
      document.getElementById('ruleta-comparecencia').textContent = seconds + ' segundos para presentarse';
      const canFinish = canFinishPrize(pending);
      document.getElementById('premio-entregado').disabled = !canFinish;
      document.getElementById('premio-ausente').disabled = !canFinish;
    } else {
      const message = manual && !draw?.tickets.length ? 'Agrega un participante para habilitar el giro.' :
        !draw || (connectedOfficial() && !draw.snapshot && !pending) ? '' :
        spinning ? 'Girando…' : eligible.length ? 'Listo para girar.' : 'No quedan boletos elegibles.';
      UI.renderWhenChanged('ruleta-resultado', message, function (result) { result.textContent = message; });
    }
    UI.renderWhenChanged('ruleta-historial', history, function (target) {
      target.innerHTML = UI.table(['Participante', 'Boleto', 'Premio', 'Estado', 'Fecha'], history.map(function (record) {
        return [esc(record.nombre), esc(record.number), esc(record.premio), esc(record.estado), esc(UI.dateTime(record.creado))];
      }), true);
    });
  }

  function render(state) {
    syncOfficialDraw(state);
    const select = document.getElementById('vil-grupo-activo');
    const previous = select.value;
    select.innerHTML = state.groups.length ? state.groups.slice().sort(function (a, b) { return a.orden - b.orden; }).map(function (g) {
      return '<option value="' + esc(g.id) + '">' + esc(g.nombre) + '</option>';
    }).join('') : '<option value="">Sin grupos inscritos</option>';
    if (previous && state.groups.some(function (g) { return g.id === previous; })) select.value = previous;

    const scores = state.scores.slice().sort(function (a, b) { return b.total - a.total; });
    document.getElementById('scores-list').innerHTML = UI.table(['Grupo', 'Total', 'Aplauso'], scores.map(function (s) {
      const group = state.groups.find(function (g) { return g.id === s.grupoId; });
      return [esc(group ? group.nombre : 'Grupo'), Number(s.total) + '/100', Number(s.aplauso)];
    }), true);

    renderDonationView('ranking-detalle');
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
      });
      document.querySelectorAll('[data-panel]').forEach(function (panel) {
        panel.hidden = panel.dataset.panel !== activeTab;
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

  // Los navegadores solo permiten audio tras una interacción del usuario. Se
  // habilita con la primera pulsación o tecla de la consola, sin botón aparte.
  function activateAudio() {
    function unlock() {
      Sound.enable().then(function (enabled) {
        if (!enabled) return;
        document.removeEventListener('pointerdown', unlock, true);
        document.removeEventListener('keydown', unlock, true);
      });
    }
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);
  }

  function setup() {
    renderScoreFields();
    Ignite.renderSequence();
    setupStageTabs();
    document.getElementById('stage-donation-view').addEventListener('change', function (event) {
      activeDonationView = event.target.value;
      renderDonationView('ranking-detalle');
      renderStage();
    });
    activateAudio();

    document.getElementById('cronometro-start').addEventListener('click', startCronometro);
    document.getElementById('cronometro-pause').addEventListener('click', stopCronometro);
    document.getElementById('cronometro-reset').addEventListener('click', resetCronometro);
    document.getElementById('mic-start').addEventListener('click', startMic);
    document.getElementById('mic-stop').addEventListener('click', stopMic);
    document.getElementById('aplauso-manual').addEventListener('input', function (event) {
      const value = Number(event.target.value);
      if (aplauso.request) stopMic();
      event.target.value = value;
      aplauso.value = value;
      document.getElementById('aplauso-bar').style.width = aplauso.value + '%';
      renderStage();
    });
    document.getElementById('vil-grupo-activo').addEventListener('change', renderStage);

    const scoreForm = document.getElementById('form-score');
    const scoreFields = document.getElementById('score-fields');
    scoreForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (scoreFields.disabled || !scoreForm.reportValidity()) return;
      const group = activeGroup();
      if (!group || localMode) return UI.toast('Selecciona un grupo en la consola conectada.', 'warn');
      const criterios = {};
      Data.criteriosVillancicos.forEach(function (criterion) {
        criterios[criterion.id] = document.getElementById('score-' + criterion.id).valueAsNumber;
      });
      scoreFields.disabled = true;
      try {
        await UI.submit(event, 'score', { subject: group.id, criterios }, true, function () {
          scoreForm.reset();
          updateScoreTotal();
          UI.toast('Puntaje guardado.');
        });
      } finally {
        scoreFields.disabled = false;
      }
    });

    Ignite.setup();
    document.addEventListener('fullscreenchange', function () {
      if (activeTab === 'ruleta') renderStage();
    });
    document.getElementById('project-fullscreen').onclick = async function () {
      const screen = document.getElementById('stage-screen');
      try {
        if (screen.requestFullscreen) await screen.requestFullscreen();
        screen.focus();
      } catch {
        UI.toast('Usa el modo de pantalla completa del navegador.', 'warn');
      }
    };
    setupDrawControls();
    document.getElementById('backup-download').onclick = downloadOfficialSnapshot;
    document.getElementById('backup-load').onclick = async function () {
      const input = document.getElementById('backup-file');
      const file = input.files[0];
      if (!file) return UI.toast('Selecciona un archivo JSON.', 'warn');
      try {
        const snapshot = JSON.parse(await file.text());
        draws.recepcion = Draw.install(snapshot);
        backupLoaded = true;
        input.value = '';
        if (!draws[drawSource]?.current && !draws[drawSource]?.retry) selectDrawSource('recepcion');
        render(Store.get());
        updateDraw();
        UI.toast('Respaldo validado. El giro usa este archivo en esta pestaña; recarga para volver al conectado.');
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
    document.getElementById('sync-status').textContent = localMode ? 'Escenario local' : 'Conectando';
    UI.initNav('escenario', { local: localMode });
    try {
      if (sessionStorage.getItem(drawPreferenceKey) === 'manual') drawSource = 'manual';
      for (const source of Object.keys(prizeDrafts)) {
        prizeDrafts[source] = (sessionStorage.getItem(prizeDraftKey + source) || '').slice(0, 120);
      }
    } catch {}
    drawSafely(function () { draws.manual = Draw.loadManual(); });
    if (localMode) {
      const form = document.getElementById('form-score');
      form.querySelector('[type=submit]').disabled = true;
      drawSafely(function () { draws.recepcion = Draw.load(); });
    } else {
      await Store.init('escenario');
    }
    setup();
    Store.subscribe(render);
    ensureDrawTimer();
  }

  window.CIYA_STAGE_RENDER = renderStage;
  window.CIYA_STAGE = { mount: mount, init: init };
  init();
})();
