(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const esc = UI.escapeHtml;
  const villancicos = Data.cronograma.find(function (actividad) { return actividad.id === 'villancicos'; });
  const lanternSchedule = Data.cronograma.find(function (actividad) { return actividad.id === 'linterna'; });
  const linterna = { carrera: 'sistemas', frase: 'Feliz Navidad CIYA', brillo: 'med' };
  const brightnessLevels = ['min', 'med', 'max'];
  const lanternStyles = {
    electricidad: { symbol: 'bolt' },
    electromecanica: { symbol: 'settings' },
    industrial: { symbol: 'engineering' },
    hidraulica: { symbol: 'water_drop', color: '#2774ff' },
    sistemas: { symbol: 'terminal', color: '#48ef2d' }
  };
  const metrics = [
    ['asistentes', 'attendees', 'Asistentes', 'groups'],
    ['boletos', 'tickets', 'Boletos registrados', 'confirmation_number'],
    ['grupos', 'groups', 'Grupos participantes', 'mic'],
    ['deseos', 'wishes', 'Deseos aprobados', 'favorite']
  ];
  const activities = [
    ['lantern-link', 'portal.html?modo=linterna#linterna', 'wb_twilight', 'Mar de Linternas', 'Ilumina el evento con el color de tu carrera.'],
    ['wishes-link', 'portal.html?modo=buzon', 'mark_email_unread', 'Buzón Digital 2027', 'Comparte un deseo para el próximo año.'],
    ['music-link', 'portal.html?modo=villancicos', 'music_note', 'Concurso de Villancicos', 'Consulta el horario y los criterios del concurso.']
  ];
  const backArrowSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>';
  let lanternMatrix;

  function wallTemplate() {
    return `
      <section class="section" id="muro" aria-labelledby="portal-wall-title">
        <div class="section-head"><h2 id="portal-wall-title">Muro de la Empatía</h2></div>
        <form class="card" id="portal-wall-form">
          <p>Si ya te acreditaste, puedes enviar tu mensaje para que lo revise el equipo de Recepción.</p>
          <p class="hint" id="portal-wall-availability" role="status" hidden></p>
          <fieldset id="portal-wall-fields">
            <div class="field">
              <label for="portal-wall-message">Tu mensaje</label>
              <textarea id="portal-wall-message" rows="4" maxlength="140" required aria-describedby="portal-wall-count"></textarea>
              <p class="hint character-counter" id="portal-wall-count"></p>
            </div>
            ${UI.personLookupTemplate('portal-wall-person', {
              label: 'Cédula o nombre del asistente acreditado',
              hint: 'Escribe tu cédula o tu nombre y elige tu registro entre las coincidencias.',
              resultsLabel: 'Asistentes acreditados',
              changeLabel: 'Cambiar asistente',
              missing: '<p class="hint" id="portal-wall-person-missing" hidden>No encontramos tu registro. <a href="#acreditacion">Acredita tu ingreso</a> y vuelve a buscar.</p>'
            })}
            <button class="btn primary" type="submit">Enviar a revisión</button>
          </fieldset>
          <p class="hint" id="portal-wall-status" role="status"></p>
        </form>
      </section>`;
  }

  function setupPublicWall() {
    const form = document.getElementById('portal-wall-form');
    const fields = document.getElementById('portal-wall-fields');
    const message = document.getElementById('portal-wall-message');
    const submitButton = form.querySelector('[type=submit]');
    const availability = document.getElementById('portal-wall-availability');
    const feedback = document.getElementById('portal-wall-status');
    const updateCount = UI.bindCounter(message, document.getElementById('portal-wall-count'), 140);
    const documentKey = 'ciya2026:wall:accredited-document';
    let accreditedDocument = '';
    try {
      const remembered = sessionStorage.getItem(documentKey);
      if (/^[0-9]{10}$/.test(remembered || '')) accreditedDocument = remembered;
    } catch {}
    let selectedDocument = '';
    let submitting = false;

    function syncSubmit() {
      submitButton.disabled = !selectedDocument || submitting || !Store.configured();
    }

    const lookup = UI.bindPersonLookup('portal-wall-person', {
      searchPeople: Store.searchWallPeople,
      renderIdentity: function (person) {
        return '<strong>' + esc(person.nombre || 'Asistente registrado') + '</strong><small>' + esc(person.cedula) + '</small>';
      },
      prefill: accreditedDocument,
      resetFormOnChange: false,
      searchError: 'No se pudieron buscar asistentes acreditados. Revisa la conexión y vuelve a intentar.',
      onSelect: function (person, focus) {
        selectedDocument = person.cedula;
        syncSubmit();
        if (focus) message.focus();
      },
      onClear: function () {
        selectedDocument = '';
        syncSubmit();
      }
    });

    function rememberDocument(documentNumber) {
      if (!/^[0-9]{10}$/.test(documentNumber || '')) return;
      accreditedDocument = documentNumber;
      try { sessionStorage.setItem(documentKey, documentNumber); } catch {}
      lookup.selectByDocument(documentNumber);
    }

    function renderAvailability(state) {
      const reason = !Store.configured() ? 'El envío requiere conexión con Supabase.' :
        state.sealed ? 'La asignación de boletos cerró. Puedes seguir enviando mensajes al Muro.' : '';
      fields.disabled = submitting || !Store.configured();
      availability.textContent = reason;
      availability.hidden = !reason;
      syncSubmit();
    }
    Store.subscribe(renderAvailability);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (fields.disabled) return;
      const text = message.value.trim();
      if (!text) {
        feedback.classList.add('pin-error');
        feedback.textContent = 'Escribe tu mensaje antes de enviarlo.';
        message.focus();
        return;
      }
      if (!selectedDocument) {
        feedback.classList.add('pin-error');
        feedback.textContent = 'Elige tu registro acreditado para enviar el mensaje.';
        lookup.input.focus();
        return;
      }
      submitting = true;
      renderAvailability(Store.get());
      feedback.classList.remove('pin-error');
      feedback.textContent = 'Enviando mensaje…';
      try {
        await Store.action('wall_submit', { message: text, cedula: selectedDocument }, false);
        rememberDocument(selectedDocument);
        message.value = '';
        updateCount();
        feedback.textContent = 'Mensaje enviado. Quedó pendiente de revisión.';
      } catch (error) {
        feedback.classList.add('pin-error');
        feedback.textContent = error.message;
      } finally {
        submitting = false;
        renderAvailability(Store.get());
      }
    });
    syncSubmit();
    return rememberDocument;
  }

  function lanternTemplate(heading) {
    return `
      <nav class="portal-shortcuts" aria-label="Navegación de actividad">
        <a class="btn ghost" href="portal.html">${backArrowSvg} Volver al portal</a>
      </nav>
      <section class="section lantern-section" id="linterna">
        <header class="lantern-heading">
          <span class="feature-icon">${UI.icon('lightbulb')}</span>
          <div><${heading}>Mar de Linternas</${heading}><p>Acto central · ${esc(lanternSchedule.hora)}</p></div>
        </header>
        <div class="lantern-layout">
          <div class="lantern-display">
            <div class="lantern-stage" id="lantern-stage" data-brightness="med">
              <div class="lantern-screen-header">
                <span class="lantern-screen-label">CIYA Navidad 2026</span>
                <button class="btn small lantern-exit" id="lantern-exit" type="button" hidden>Salir de pantalla completa</button>
              </div>
              <div class="lantern-frame">
                <div class="lantern-garland" aria-hidden="true">${'<span></span>'.repeat(13)}</div>
                <div class="lantern-board">
                  <canvas id="lantern-canvas" aria-hidden="true" hidden></canvas>
                  <p class="lantern-message" id="lantern-message">Feliz Navidad CIYA</p>
                </div>
              </div>
              <div class="lantern-bar">
                <span class="lantern-meta" id="lantern-carrera">Sistemas y Software</span>
                <span class="lantern-progress" id="lantern-part" role="status" hidden></span>
                <button class="btn small" id="lantern-next" hidden>Siguiente parte</button>
              </div>
            </div>
            <div class="lantern-adjustments">
              <button class="btn small" type="button" id="lantern-pause" disabled>${UI.icon('pause')}<span>Pausar</span></button>
              <div class="brightness-controls" role="group" aria-label="Brillo visual">
                ${UI.icon('brightness_medium')}
                <button class="btn small" type="button" data-brightness="min" aria-pressed="false" aria-label="Brillo mínimo">Mín.</button>
                <button class="btn small" type="button" data-brightness="med" aria-pressed="true" aria-label="Brillo medio">Med.</button>
                <button class="btn small" type="button" data-brightness="max" aria-pressed="false" aria-label="Brillo máximo">Máx.</button>
              </div>
            </div>
            <div class="lantern-controls">
              <button class="btn primary" type="button" id="lantern-fullscreen">
                <svg class="lantern-fullscreen-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                  <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>
                </svg>
                Pantalla completa
              </button>
            </div>
            <p class="hint" id="lantern-offline-note" role="status">Si pierdes conexión, mantén abierta esta pestaña y evita recargarla.</p>
          </div>
          <div class="lantern-setup">
            <fieldset class="field">
              <legend>Carrera</legend>
              <div class="chips" id="linterna-carreras"></div>
            </fieldset>
            <fieldset class="field">
              <legend>Mensaje navideño</legend>
              <div class="chips" id="linterna-frases"></div>
              <label class="custom-message" for="linterna-custom">Mensaje propio (hasta 60 caracteres)</label>
              <input id="linterna-custom" maxlength="60" placeholder="Tu mensaje navideño" aria-describedby="linterna-custom-counter linterna-feedback">
              <p class="hint character-counter" id="linterna-custom-counter"></p>
              <p class="hint" id="linterna-feedback" role="status" hidden></p>
            </fieldset>
          </div>
        </div>
      </section>`;
  }

  function checkinTemplate() {
    const options = function (items) {
      return items.map(function (item) {
        return '<option value="' + esc(item.id) + '">' + esc(item.nombre) + '</option>';
      }).join('');
    };
    return `
      <section class="section card portal-checkin" id="acreditacion" aria-labelledby="checkin-title">
        <div class="section-head"><h2 id="checkin-title">Acreditación</h2></div>
        <p>Registra tu ingreso al evento y recibe el comprobante en tu correo.</p>
        <p class="hint" id="checkin-availability" role="status" hidden></p>
        <form id="form-checkin" aria-labelledby="checkin-title">
          <fieldset id="checkin-fields">
            <div class="form-row">
              <div class="field">
                <label for="checkin-first-name">Primer nombre</label>
                <input id="checkin-first-name" name="primer_nombre" autocomplete="given-name" maxlength="120" data-checkin-name required>
              </div>
              <div class="field">
                <label for="checkin-second-name">Segundo nombre</label>
                <input id="checkin-second-name" name="segundo_nombre" autocomplete="additional-name" maxlength="120" data-checkin-name required>
              </div>
              <div class="field">
                <label for="checkin-first-surname">Primer apellido</label>
                <input id="checkin-first-surname" name="primer_apellido" autocomplete="off" maxlength="120"
                  aria-describedby="checkin-surname-hint" data-checkin-name required>
              </div>
              <div class="field">
                <label for="checkin-second-surname">Segundo apellido</label>
                <input id="checkin-second-surname" name="segundo_apellido" autocomplete="off" maxlength="120"
                  aria-describedby="checkin-surname-hint" data-checkin-name required>
              </div>
            </div>
            <p class="hint" id="checkin-surname-hint">Escribe cada apellido compuesto en un solo campo, por ejemplo, De la Cruz.</p>
            <div class="form-row">
              <div class="field">
                <label for="checkin-document">Cédula</label>
                <input id="checkin-document" inputmode="numeric" pattern="[0-9]{10}" aria-describedby="checkin-document-hint" required>
                <p class="hint" id="checkin-document-hint"></p>
              </div>
              <div class="field">
                <label for="checkin-email">Correo para el comprobante</label>
                <input id="checkin-email" type="email" autocomplete="email" maxlength="254" required>
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label for="checkin-career">Carrera</label>
                <select id="checkin-career" required><option value="">Selecciona tu carrera</option>${options(Data.carreras)}</select>
              </div>
              <div class="field">
                <label for="checkin-cycle">Ciclo</label>
                <select id="checkin-cycle" required><option value="">Selecciona tu ciclo</option>${options(Data.ciclos)}</select>
              </div>
            </div>
            <label><input id="checkin-confirm" type="checkbox" required> Confirmo que estos datos me pertenecen.</label>
            <button class="btn primary wide" type="submit">Registrar mi acreditación</button>
          </fieldset>
        </form>
        <p class="hint checkin-feedback" id="checkin-feedback" role="status" tabindex="-1" hidden></p>
      </section>`;
  }

  function setupCheckin(rememberWallDocument) {
    const byId = function (id) { return document.getElementById(id); };
    const form = byId('form-checkin');
    const fields = byId('checkin-fields');
    const availability = byId('checkin-availability');
    const feedback = byId('checkin-feedback');
    const nameFields = Array.from(form.querySelectorAll('[data-checkin-name]'));
    const nameWord = /^\p{L}[\p{L}\p{M}]*(?:[’'-]\p{L}[\p{L}\p{M}]*)*\.?$/u;
    const maxFullNameLength = 120;
    const documentNumber = byId('checkin-document');
    let submitting = false;

    UI.bindStudentDocument(documentNumber, byId('checkin-document-hint'));
    for (const input of nameFields) {
      UI.bindFilteredText(input, function (value) {
        return value.replace(/\s/g, ' ').replace(/[^\p{L}\p{M} .'’-]/gu, '');
      }, maxFullNameLength);
      input.addEventListener('input', function () {
        for (const field of nameFields) field.setCustomValidity('');
      });
    }
    form.addEventListener('input', function () { feedback.hidden = true; });

    function renderAvailability(state) {
      const message = !Store.configured() ? 'La acreditación estará disponible cuando se configure la conexión.' :
        state.sealed ? 'Recepción está sellada. La acreditación está cerrada.' : '';
      fields.disabled = submitting || Boolean(message);
      availability.textContent = message;
      availability.hidden = !message;
    }
    Store.subscribe(renderAvailability);

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (fields.disabled) return;
      const nameParts = {};
      for (const input of nameFields) {
        const part = input.value.normalize('NFC').trim().replace(/\s+/g, ' ');
        if (!part.split(' ').every(function (word) { return nameWord.test(word); })) {
          input.setCustomValidity('Completa este campo con letras. Puedes usar espacios, apóstrofes y guiones.');
          input.reportValidity();
          return;
        }
        nameParts[input.name] = part;
      }
      if (Array.from(Object.values(nameParts).join(' ')).length > maxFullNameLength) {
        const lastSurname = byId('checkin-second-surname');
        lastSurname.setCustomValidity('El nombre completo admite hasta 120 caracteres.');
        lastSurname.reportValidity();
        return;
      }
      const payload = {
        ...nameParts,
        cedula: documentNumber.value,
        carrera: byId('checkin-career').value,
        ciclo: byId('checkin-cycle').value,
        email: byId('checkin-email').value.trim(),
        confirmed: byId('checkin-confirm').checked
      };
      submitting = true;
      renderAvailability(Store.get());
      feedback.hidden = false;
      feedback.classList.remove('pin-error');
      feedback.textContent = 'Registrando tu acreditación…';
      try {
        await Store.action('public_checkin', payload, false);
        rememberWallDocument(payload.cedula);
        form.reset();
        feedback.textContent = 'Tu acreditación quedó registrada. Revisa tu correo para ver el comprobante. Envía tu mensaje desde el Muro de la Empatía y confírmalo en Recepción para obtener el boleto base.';
      } catch (error) {
        feedback.classList.add('pin-error');
        feedback.textContent = error.message;
      } finally {
        submitting = false;
        renderAvailability(Store.get());
        feedback.focus();
      }
    });
  }

  function template() {
    return `
      <section class="portal-hero" id="inicio">
        <div class="portal-intro">
          <h1>Ingenio que ilumina <em>la Navidad</em></h1>
          <p>Punto de encuentro, ciencia aplicada y fraternidad navideña de la comunidad universitaria UTC.</p>
        </div>
        <figure class="portal-illustration">
          <div class="tree-art">
            <div class="tree-art-content">
              <img src="modules/portal-linterna/media/arbol-navidad.webp" width="1024" height="1024" alt="Árbol de Navidad verde con luces y una estrella doradas">
            </div>
            <div class="tree-sparkles" aria-hidden="true">
              <span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
          <figcaption>5 carreras, 1 energía solidaria</figcaption>
        </figure>
      </section>

      ${checkinTemplate()}

      <section class="section" aria-labelledby="event-metrics-title">
        <div class="section-head portal-section-head">
          <h2 id="event-metrics-title">${UI.icon('sensors')} Métricas del evento</h2>
          <p class="metric-status" id="metrics-status" role="status">Consultando métricas…</p>
        </div>
        <div class="event-summary">
          ${metrics.map(function ([name, , label, symbol]) {
            return `<div class="metric-card metric-${name}">
              <div class="metric-heading"><span class="label">${label}</span><span class="feature-icon">${UI.icon(symbol)}</span></div>
              <div class="stat" id="stat-${name}">—</div>
            </div>`;
          }).join('')}
        </div>
      </section>

      <section class="section" aria-labelledby="event-activities-title">
        <div class="section-head portal-section-head portal-activities-head">
          <h2 id="event-activities-title">Actividades centrales</h2>
          <a class="btn primary portal-schedule-link" href="cronograma.html">
            ${UI.icon('schedule')} Ver cronograma
          </a>
        </div>
        <div class="event-actions">
          ${activities.map(function ([className, href, symbol, title, description]) {
            return `<a class="event-action ${className}" href="${href}">
              <span class="feature-icon">${UI.icon(symbol)}</span>
              <div class="event-action-copy"><h3>${title}</h3><p>${description}</p></div>
              <span class="event-action-arrow">${UI.icon('arrow_forward_ios')}</span>
            </a>`;
          }).join('')}
        </div>
      </section>

      <section class="section card" id="registro">
        <h2>Registro para el Gran Sorteo</h2>
        <p>Completa tu <a href="#acreditacion">acreditación en el Portal</a>. Lleva tu credencial o documento de identificación para las actividades que requieren validación en Recepción.</p>
        <ul>
          <li>Ingreso acreditado y mensaje en el Muro de la Empatía: 1 boleto base.</li>
          <li>QR Dorado canjeado: 3 boletos extra.</li>
        </ul>
        <p>Las donaciones se reciben únicamente por curso para la Copa Solidaria y no otorgan boletos para la ruleta.</p>
        <p class="hint">La acreditación, las donaciones y los canjes están disponibles hasta que el equipo confirme el cierre. Cada estudiante puede ganar un premio y tiene 45 segundos para presentarse con su identificación.</p>
      </section>

      ${wallTemplate()}

      <section class="section" id="puertas">
        <div class="section-head"><div><span class="kicker">Actividad II</span><h2>Puertas Decoradas por Carrera</h2></div></div>
        <div class="card">
          <div class="grid cols-2">
            <div><h3>Espacios asignados</h3><div id="espacios-puertas"></div></div>
            <div><h3>Matriz de evaluación</h3><div id="criterios-puertas"></div><p class="hint">El cronograma prevé la instalación hasta las 15:00 y la evaluación de 15:30 a 16:45. Se prioriza reciclaje, bajo costo y protección de bienes institucionales.</p></div>
          </div>
        </div>
      </section>

      <section class="section" id="ranking">
        <div class="section-head"><h2>Copa Solidaria Inter-Carreras</h2></div>
        <div class="card" id="ranking-portal"><p class="empty">Consultando los aportes por carrera…</p></div>
        ${UI.careerRecordsTemplate()}
      </section>`;
  }

  function villancicosTemplate() {
    return `
      <nav class="portal-shortcuts" aria-label="Navegación de actividad">
        <a class="btn ghost" href="portal.html">${backArrowSvg} Volver al portal</a>
      </nav>
      <section class="section" id="villancicos" aria-labelledby="villancicos-title">
        <header class="villancicos-header">
          <div class="villancicos-lights" aria-hidden="true">${'<span></span>'.repeat(12)}</div>
          <h1 id="villancicos-title">Concurso de Villancicos <span>CIYA tiene Talento</span></h1>
          <p><time datetime="${esc(Data.evento.fechaISO)}">${esc(Data.evento.fecha)}</time> · ${esc(villancicos.hora)}</p>
          <p>Hall Principal · Hasta 3 minutos por grupo</p>
        </header>
        <details class="card villancicos-criteria">
          <summary>Criterios de evaluación</summary>
          <ul>${Data.criteriosVillancicos.map(function (criterion) {
            return '<li><strong>' + esc(criterion.nombre) + '</strong><p>' + esc(criterion.detalle) + '</p></li>';
          }).join('')}</ul>
        </details>
      </section>`;
  }

  function buzonTemplate() {
    return `
      <nav class="portal-shortcuts" aria-label="Navegación de actividad">
        <a class="btn ghost" href="portal.html">${backArrowSvg} Volver al portal</a>
      </nav>
      <section class="section" id="buzon">
        <div class="section-head"><div><span class="kicker">QR junto al Rincón Instagrameable</span><h1>Buzón “Compilando Deseos 2027”</h1></div></div>
        <div class="grid cols-2">
          <div id="buzon-root"></div>
          <div class="card"><h2>Frases aprobadas</h2><div class="frases-aprobadas" id="frases-aprobadas"><p class="empty">Consultando las frases aprobadas…</p></div></div>
        </div>
      </section>`;
  }

  function renderChips(containerId, items, onChange) {
    const container = document.getElementById(containerId);
    container.innerHTML = items.map(function (item) {
      const style = item.color ? ' style="--chip-color:' + item.color + '"' : '';
      return '<button type="button" class="chip" data-id="' + esc(item.id) + '"' + style + ' aria-pressed="false">' +
        (item.symbol ? UI.icon(item.symbol) : '') + '<span>' + esc(item.nombre) + '</span></button>';
    }).join('');
    container.querySelectorAll('.chip').forEach(function (button) {
      button.addEventListener('click', function () { onChange(button.dataset.id); });
    });
  }

  function saveLantern() {
    try { localStorage.setItem('ciya2026:linterna', JSON.stringify(linterna)); } catch {}
  }

  function setLanternBrightness(level) {
    linterna.brillo = level;
    document.getElementById('lantern-stage').dataset.brightness = level;
    document.querySelectorAll('.brightness-controls button').forEach(function (button) {
      button.setAttribute('aria-pressed', button.dataset.brightness === level);
    });
    saveLantern();
  }

  function applyLantern() {
    const stage = document.getElementById('lantern-stage');
    const message = document.getElementById('lantern-message');
    const meta = document.getElementById('lantern-carrera');
    const carrera = Store.carrera(linterna.carrera);
    const color = lanternStyles[carrera.id]?.color || carrera.color;
    stage.style.setProperty('--lantern-color', color);
    message.textContent = linterna.frase;
    meta.textContent = carrera.nombre;
    if (lanternMatrix) lanternMatrix.show(linterna.frase, color);
    document.querySelectorAll('#linterna-carreras .chip, #linterna-frases .chip').forEach(function (button) {
      const selected = button.dataset.id === (button.parentElement.id === 'linterna-carreras' ? linterna.carrera : linterna.frase);
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', selected);
    });
    saveLantern();
  }

  function chooseLanternCarrera(id) {
    linterna.carrera = id;
    applyLantern();
  }

  function setupLantern() {
    try {
      const saved = JSON.parse(localStorage.getItem('ciya2026:linterna') || 'null');
      if (saved && typeof saved.frase === 'string' && Data.carreras.some(function (career) { return career.id === saved.carrera; })) {
        linterna.carrera = saved.carrera;
        linterna.frase = saved.frase.trim().slice(0, 60) || Data.frasesLinterna[0];
        if (brightnessLevels.includes(saved.brillo)) linterna.brillo = saved.brillo;
      }
    } catch (error) { console.warn(error); }

    const customMessage = document.getElementById('linterna-custom');
    if (!Data.frasesLinterna.includes(linterna.frase)) customMessage.value = linterna.frase;
    const updateCounter = UI.bindCounter(customMessage, document.getElementById('linterna-custom-counter'), 60);

    renderChips('linterna-carreras', Data.carreras.map(function (career) {
      return { ...career, ...lanternStyles[career.id] };
    }), chooseLanternCarrera);
    renderChips('linterna-frases', Data.frasesLinterna.map(function (phrase) {
      return { id: phrase, nombre: phrase };
    }), function (phrase) {
      linterna.frase = phrase;
      customMessage.value = '';
      updateCounter();
      applyLantern();
    });

    customMessage.addEventListener('input', function (event) {
      linterna.frase = event.target.value.trim() || Data.frasesLinterna[0];
      applyLantern();
    });

    const stage = document.getElementById('lantern-stage');
    const exit = document.getElementById('lantern-exit');
    const canvas = document.getElementById('lantern-canvas');
    const pause = document.getElementById('lantern-pause');
    const next = document.getElementById('lantern-next');
    const progress = document.getElementById('lantern-part');
    const feedback = document.getElementById('linterna-feedback');
    lanternMatrix = window.CIYA_LANTERN_MATRIX.create(canvas, function (state) {
      pause.disabled = state.mode !== 'scroll';
      pause.querySelector('.material-symbols-outlined').textContent = state.paused ? 'play_arrow' : 'pause';
      pause.lastElementChild.textContent = state.paused ? 'Reanudar' : 'Pausar';
      next.hidden = progress.hidden = state.mode !== 'parts';
      progress.textContent = next.hidden ? '' : 'Parte ' + state.part + ' de ' + state.count;
      feedback.hidden = state.missing.size === 0;
      feedback.textContent = feedback.hidden ? '' : 'Algunos símbolos se representan con un signo de interrogación.';
    });
    if (lanternMatrix) {
      canvas.hidden = false;
      document.getElementById('lantern-message').classList.add('is-drawn');
      pause.addEventListener('click', lanternMatrix.togglePlaying);
      next.addEventListener('click', lanternMatrix.nextPart);
    }
    document.querySelectorAll('.brightness-controls button').forEach(function (button) {
      button.addEventListener('click', function () { setLanternBrightness(button.dataset.brightness); });
    });
    setLanternBrightness(linterna.brillo);

    const fullscreen = document.getElementById('lantern-fullscreen');
    fullscreen.addEventListener('click', async function () {
      stage.classList.add('live');
      exit.hidden = false;
      exit.focus({ preventScroll: true });
      try {
        if (stage.requestFullscreen) await stage.requestFullscreen();
      } catch { /* The CSS view is available with or without fullscreen permission. */ }
    });
    function closePreview() {
      stage.classList.remove('live');
      exit.hidden = true;
      fullscreen.focus({ preventScroll: true });
    }
    exit.addEventListener('click', async function () {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else closePreview();
    });
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && stage.classList.contains('live')) closePreview();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !document.fullscreenElement && stage.classList.contains('live')) closePreview();
    });
    applyLantern();
  }

  function setupEstaticos() {
    document.getElementById('espacios-puertas').innerHTML = Data.carreras.map(function (c) {
      return '<p><span class="carrera-dot" style="--dot-color:' + c.color + '"></span><strong>' + esc(c.nombre) + '</strong><br><small>Aulas ' + esc(c.aula) + '</small></p>';
    }).join('');
    document.getElementById('criterios-puertas').innerHTML = Data.criteriosPuertas.map(function (c) {
      return '<p><strong>' + esc(c.nombre) + '</strong><br><small>' + esc(c.detalle) + '</small></p>';
    }).join('');
    UI.bindCareerRecords(document.getElementById('ranking-portal'), { load: Store.publicCareerRecords });
    setupCheckin(setupPublicWall());
  }

  function render(state) {
    const status = document.getElementById('metrics-status');
    const online = Store.isRemote();
    if (status) {
      status.textContent = online ? 'En vivo' : state.ranking.length ? 'Última consulta' : 'Métricas no disponibles';
      status.classList.toggle('online', online);
      metrics.forEach(function ([id, key]) {
        document.getElementById('stat-' + id).textContent = state.counts[key] ?? '—';
      });
    }
    const frasesEl = document.getElementById('frases-aprobadas');
    const rankingEl = document.getElementById('ranking-portal');
    if (rankingEl) UI.renderWhenChanged('ranking-portal', state.ranking, function (element) {
      if (!state.ranking.length) {
        element.textContent = 'Marcador aún no disponible.';
        return;
      }
      UI.renderRanking('ranking-portal', Store.ranking(), UI.careerRecordsAction);
    });
    if (!state.ranking.length) {
      if (frasesEl) frasesEl.textContent = 'Frases aprobadas aún no disponibles.';
      return;
    }
    if (frasesEl) {
      frasesEl.innerHTML = state.deseos.slice(-3).map(function (wish) {
        return '<blockquote class="muted">“' + esc(wish.frase) + '” — ' + esc(wish.nombre) + '</blockquote>';
      }).join('') || '<p class="empty">Aún no hay frases aprobadas.</p>';
    }
  }

  function mount(mode) {
    const root = document.getElementById('portal-root');
    if (mode === 'linterna') root.innerHTML = lanternTemplate('h1');
    else if (mode === 'villancicos') root.innerHTML = villancicosTemplate();
    else if (mode === 'buzon') root.innerHTML = buzonTemplate();
    else root.innerHTML = template();
  }

  async function init() {
    const mode = new URLSearchParams(location.search).get('modo');
    mount(mode);
    if (mode === 'linterna') {
      setupLantern();
      const offlineNote = document.getElementById('lantern-offline-note');
      const updateConnectionNote = function () {
        offlineNote.textContent = navigator.onLine
          ? 'Si pierdes conexión, mantén abierta esta pestaña y evita recargarla.'
          : 'Sin conexión. La linterna sigue funcionando. Evita recargar esta pestaña.';
      };
      window.addEventListener('online', updateConnectionNote);
      window.addEventListener('offline', updateConnectionNote);
      updateConnectionNote();
      document.body.classList.add('lantern-page');
      document.title = 'Mar de Linternas | CIYA Navidad 2026';
      document.getElementById('sync-status').hidden = true;
      UI.initNav('portal');
      return;
    }
    if (mode === 'villancicos') {
      document.title = 'Villancicos CIYA | CIYA Navidad 2026';
    } else if (mode === 'buzon') {
      document.title = 'Buzón Digital 2027 | CIYA Navidad 2026';
    } else {
      setupEstaticos();
    }
    UI.initNav('portal');
    if (Store.configured()) await Store.init();
    Store.subscribe(render);
  }

  window.CIYA_PORTAL = { mount, init };
  init();
})();
