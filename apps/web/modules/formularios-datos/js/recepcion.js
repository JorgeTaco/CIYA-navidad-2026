(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const XLSX = window.CIYA_XLSX;
  const esc = UI.escapeHtml;
  const topCourseColumns = ['Carrera', 'Ciclo', 'Paralelo', 'Juguetes', 'Fundas de caramelos', 'Víveres', 'Total'];
  const byId = function (id) { return document.getElementById(id); };
  const value = function (id) { return byId(id).value.trim(); };
  const checked = function (id) { return byId(id).checked; };
  const operations = [
    { id: 'donar', title: 'Registrar una donación por curso', template: donationTemplate, setup: setupDonation },
    { id: 'canjear', title: 'Canje de QR Dorados', template: goldTemplate, setup: setupGold }
  ];
  const isGoldDesk = byId('recepcion-root').dataset.panel === 'canje';
  const params = new URLSearchParams(location.search);
  const mode = params.get('modo');
  const operation = operations.find(function (item) { return item.id === (isGoldDesk ? 'canjear' : mode); });
  const scope = isGoldDesk ? 'canje' : operation?.id === 'donar' ? 'donaciones' : 'recepcion';
  let displayedGoldClaim;
  const wallReviewing = new Set();

  function selectOptions(items) {
    return items.map(function (item) {
      return '<option value="' + esc(item.id) + '">' + esc(item.nombre) + '</option>';
    }).join('');
  }

  function wallTemplate() {
    return `
      <div class="card">
        <p class="hint">Selecciona a un estudiante acreditado para enviar su mensaje o una corrección a revisión.</p>
        <form id="form-wall">
          ${UI.personLookupTemplate('wall', {
            missing: '<p class="hint" id="wall-missing" hidden>Si aún falta la acreditación, pide al estudiante que complete el formulario del Portal. <a href="portal.html#acreditacion" target="_blank" rel="noopener">Abrir acreditación</a></p>'
          })}
          <p class="hint student-search-status" id="wall-status" role="status"></p>
          <button class="btn ghost" id="wall-retry" type="button" hidden>Cargar mensaje guardado</button>
          <fieldset class="reception-fields" id="wall-fields" disabled hidden>
            <div class="field">
              <label for="wall-mensaje">Mensaje del Muro</label>
              <textarea class="wall-message" id="wall-mensaje" rows="5" maxlength="140" required aria-describedby="wall-hint wall-mensaje-counter"></textarea>
              <p class="hint" id="wall-hint"></p>
              <p class="hint character-counter" id="wall-mensaje-counter"></p>
            </div>
            <button class="btn primary wide" id="wall-save" type="submit" disabled>Enviar a revisión</button>
          </fieldset>
        </form>
      </div>`;
  }

  function donationTemplate() {
    const categories = [
      ['juguetes', 'Juguetes funcionales'],
      ['caramelos', 'Fundas de caramelos'],
      ['viveres', 'Víveres']
    ];
    return `
      <form class="card donation-form" id="form-donation" aria-labelledby="reception-title">
        <fieldset class="donation-form-section">
          <legend>Datos del curso</legend>
          <div class="donation-course-fields">
            <div class="field">
              <label for="don-carrera">Carrera</label>
              <select id="don-carrera" required>
                <option value="">Selecciona una carrera</option>${selectOptions(Data.carreras)}
              </select>
            </div>
            <div class="field">
              <label for="don-ciclo">Ciclo</label>
              <select id="don-ciclo" required>
                <option value="">Selecciona un ciclo</option>${selectOptions(Data.ciclos)}
              </select>
            </div>
            <div class="field">
              <label for="don-paralelo">Paralelo</label>
              <select id="don-paralelo" required>
                <option value="">Selecciona un paralelo</option>
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </div>
          </div>
        </fieldset>
        <fieldset class="donation-form-section" aria-describedby="don-quantity-hint">
          <legend>Cantidades entregadas</legend>
          <p class="hint" id="don-quantity-hint">Deja en cero las categorías que el curso no entrega.</p>
          <div class="donation-quantity-fields">
            ${categories.map(function ([key, label]) {
              return `<div class="field donation-quantity">
                <label for="don-${key}"><i class="donation-color-${key}" aria-hidden="true"></i>${label}</label>
                <input id="don-${key}" type="number" inputmode="numeric" min="0" max="1000" value="0" required>
              </div>`;
            }).join('')}
          </div>
        </fieldset>
        <div class="donation-form-footer">
          <p id="don-result" role="status"></p>
          <button class="btn primary" type="submit">Registrar donación</button>
        </div>
      </form>`;
  }

  function goldTemplate() {
    return `
      <form class="card" id="form-gold" aria-labelledby="reception-title">
        <p class="hint">Verifica la captura del QR Dorado y la credencial estudiantil. El canje está disponible hasta el sellado de recepción.</p>
        <div class="field">
          <label for="oro-codigo">Código de canje</label>
          <input id="oro-codigo" required autocomplete="off" autocapitalize="characters" spellcheck="false"
            aria-describedby="oro-codigo-ayuda oro-codigo-error">
          <p class="hint" id="oro-codigo-ayuda">Ingresa los 10 caracteres que aparecen en la captura.</p>
          <p class="pin-error" id="oro-codigo-error" role="alert" hidden></p>
        </div>
        <div class="field">
          <label for="oro-cedula">Cédula del estudiante</label>
          <input id="oro-cedula" inputmode="numeric" pattern="[0-9]{10}" required autocomplete="off"
            aria-describedby="oro-cedula-hint" aria-controls="oro-search-results">
          <p class="hint" id="oro-cedula-hint"></p>
          <p class="hint student-search-status" id="oro-search-status" role="status"></p>
          <ul class="student-search-results" id="oro-search-results" aria-label="Estudiantes encontrados" hidden></ul>
        </div>
        <label><input id="oro-declaracion" type="checkbox" required> Captura del QR Dorado, credencial estudiantil y juego limpio verificados</label>
        <button class="btn primary wide" type="submit">Validar y asignar 3 boletos</button>
      </form>
      <div class="gold-availability" id="estado-dorados" aria-label="Estado de los QR Dorados"></div>`;
  }

  function navigationTemplate() {
    const links = [
      { href: 'recepcion.html', label: 'Inicio', active: !operation },
      { href: 'recepcion.html?modo=donar', label: 'Donar', active: operation?.id === 'donar' }
    ];
    return `<nav class="reception-nav" aria-label="Operaciones de recepción">
      ${links.map(function (link) {
        return '<a class="btn ' + (link.active ? 'primary' : 'ghost') + '" href="' + link.href + '"' +
          (link.active ? ' aria-current="page"' : '') + '>' + link.label + '</a>';
      }).join('')}
    </nav>`;
  }

  function workspaceTemplate(content, headingId) {
    return `
      <div class="card" id="reception-sealed" role="status" hidden>
        <p>Recepción está sellada. La reapertura se gestiona en Escenario → Gran Ruleta.</p>
      </div>
      <section class="reception-workspace" id="reception-workspace" aria-labelledby="${headingId}">
        ${content}
      </section>
      <section class="card receipt-card" id="receipt-card" aria-labelledby="receipt-heading" hidden>
        <h2 id="receipt-heading">Último comprobante</h2>
        <div id="chk-result" tabindex="-1" aria-live="polite"></div>
      </section>`;
  }

  function overviewTemplate() {
    return `
      <section id="muro" aria-labelledby="wall-heading">
        <div class="section-head"><h2 id="wall-heading" tabindex="-1">Muro de la Empatía</h2></div>
        ${workspaceTemplate(wallTemplate(), 'wall-heading')}
        <section class="section card" aria-labelledby="wall-review-heading">
          <div class="section-head">
            <h3 id="wall-review-heading">Mensajes pendientes de revisión</h3>
            <button class="btn small" id="export-wall" type="button">Descargar mensajes en Excel</button>
          </div>
          <p class="hint" id="wall-export-status" role="status" hidden></p>
          <p class="hint" id="wall-review-status" role="status"></p>
          <div id="wall-review-list"></div>
        </section>
      </section>
      <section class="section">
        <div class="section-head"><div><span class="kicker">En vivo</span><h2>Copa Solidaria Inter-Carreras</h2></div><button class="btn small" id="export-ranking">Descargar aportes CSV</button></div>
        <div class="card" id="ranking-recepcion"></div>
        ${UI.careerRecordsTemplate()}
      </section>
      <section class="section card" aria-labelledby="donation-report-title">
        <div class="section-head">
          <h2 id="donation-report-title">Comparativo de donaciones por carrera</h2>
          <button class="btn small" id="export-donation-report" type="button" disabled>Descargar reporte en Excel</button>
        </div>
        <div id="donation-report"></div>
      </section>
      <section class="section card" aria-labelledby="top-donation-course-title">
        <div class="section-head">
          <h2 id="top-donation-course-title">Curso con mayor aporte de la facultad</h2>
          <button class="btn small" id="export-top-donation-course" type="button" disabled>Descargar reporte en Excel</button>
        </div>
        <div id="top-donation-course"></div>
      </section>`;
  }

  function template(title) {
    return `
      <div class="section-head reception-heading">
        <h1 id="reception-title">${title}</h1>
      </div>
      <div id="locked" hidden><p class="empty">Inicia sesión con una cuenta de recepción.</p></div>
      <div id="panel" hidden>
        ${scope === 'recepcion' || (scope === 'donaciones' && Store.sessionRoles().includes('recepcion')) ? navigationTemplate() : ''}
        ${operation ? workspaceTemplate(operation.template(), 'reception-title') : overviewTemplate()}
      </div>`;
  }

  function mount() {
    const root = byId('recepcion-root');
    const title = operation ? operation.title : 'Recepción solidaria';
    root.classList.toggle('reception-operation', Boolean(operation));
    root.innerHTML = template(title);
    document.title = title + ' | CIYA Navidad 2026';
  }

  function showReceipt(result) {
    byId('receipt-card').hidden = false;
    if (result.pendiente) {
      byId('chk-result').textContent = 'Operación registrada. Los boletos serán válidos al acreditar el ingreso.';
      return;
    }
    const count = result.tickets.length;
    const summary = count + (count === 1 ? ' boleto' : ' boletos');
    const text = result.nombre + ' · ' + summary + '\n' + result.tickets.join('\n');
    byId('chk-result').innerHTML = '<p><strong>' + esc(result.nombre) + '</strong> · ' + summary +
      '</p><p class="ticket-list">' + result.tickets.map(esc).join('<br>') +
      '</p><p>Comprobante en pantalla. El correo se envía al acreditar el ingreso en el Portal.</p>' +
      '<div class="receipt-actions"><button class="btn small" id="copy-receipt" type="button">Copiar comprobante</button></div>';
    byId('copy-receipt').onclick = function () { UI.copy(text); };
  }

  function bind(id, action, payload, completed, busyControl) {
    const form = byId(id);
    form.addEventListener('submit', async function (event) {
      const data = payload();
      if (!data) {
        event.preventDefault();
        return;
      }
      if (busyControl) busyControl.disabled = true;
      await UI.submit(event, action, data, true, function (result) {
        displayedGoldClaim = action === 'redeem' ? { slot: result.gold_slot, tickets: result.tickets } : null;
        showReceipt(result);
        if (displayedGoldClaim && Store.isRemote()) updateGoldReceipt(Store.get().qrClaims);
        form.reset();
        if (completed) completed(data);
        if (form.getClientRects().length) byId('chk-result').focus();
        UI.toast('Operación registrada.');
      });
      if (busyControl) busyControl.disabled = false;
    });
  }

  function renderOverview(state) {
    renderOperation(state);
    renderWallQueue(state);
    UI.renderWhenChanged('ranking-recepcion', state.ranking, function (element) {
      if (state.ranking.length) UI.renderRanking('ranking-recepcion', Store.ranking(), UI.careerRecordsAction);
      else element.textContent = 'Marcador aún no disponible.';
    });
    byId('export-donation-report').disabled = state.ranking.length === 0;
    UI.renderWhenChanged('donation-report', state.ranking, function (element) {
      renderDonationReport(element, state.ranking);
    });
    byId('export-top-donation-course').disabled = !state.topDonationCourses?.length;
    UI.renderWhenChanged('top-donation-course', state.topDonationCourses ?? null, function (element) {
      renderTopDonationCourses(element, state.topDonationCourses);
    });
  }

  function topCourseRows(courses) {
    return courses.map(function (course) {
      return [Store.carrera(course.carrera).nombre, Store.cicloNombre(course.ciclo), course.paralelo,
        course.juguetes, course.caramelos, course.viveres, course.total];
    });
  }

  function renderTopDonationCourses(element, courses) {
    if (!courses?.length) {
      element.textContent = courses ? 'Aún no hay donaciones por curso.' : 'El reporte aún no está disponible.';
      return;
    }
    const rows = topCourseRows(courses).map(function (row) { return row.map(esc); });
    element.innerHTML = (courses.length > 1 ? '<p>Empate en la cantidad total donada.</p>' : '') +
      UI.table(topCourseColumns, rows, true);
  }

  function renderDonationReport(element, rows) {
    if (!rows.length) {
      element.innerHTML = '<p class="empty">Aún no hay totales disponibles.</p>';
      return;
    }

    const categories = [
      ['juguetes', 'Juguetes'],
      ['caramelos', 'Fundas de caramelos'],
      ['viveres', 'Víveres']
    ];
    const report = UI.donationReportRows(rows).map(function (row) {
      return { nombre: row.nombre, counts: categories.map(([key]) => Math.max(0, Number(row[key]) || 0)) };
    });
    const largest = Math.max(1, ...report.flatMap(({ counts }) => counts));
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, largest / 4)));
    const step = Math.ceil(largest / (4 * magnitude)) * magnitude;
    const axis = [4, 3, 2, 1, 0].map(function (tick) {
      return '<span>' + (tick * step) + '</span>';
    }).join('');
    const groups = report.map(function ({ nombre, counts }) {
      const columns = categories.map(function ([key, label], index) {
        const count = counts[index];
        return '<div class="donation-chart-column" style="--column-height:' + (count / (4 * step) * 100) +
          '%" aria-label="' + label + ': ' + count + '" role="img">' +
          '<span aria-hidden="true">' + count + '</span><i aria-hidden="true" class="donation-color-' + key + '"></i></div>';
      }).join('');
      return '<section class="donation-chart-group" aria-label="' + esc(nombre) + '">' +
        '<div class="donation-chart-columns">' + columns + '</div>' +
        '<h3>' + esc(nombre) + '</h3></section>';
    }).join('');
    const legend = categories.map(function ([key, label]) {
      return '<span><i class="donation-color-' + key + '" aria-hidden="true"></i>' + label + '</span>';
    }).join('');
    element.innerHTML = '<div class="donation-chart-scroll" tabindex="0" role="region" aria-label="Gráfico de donaciones">' +
      '<div class="donation-chart"><div class="donation-chart-axis" aria-hidden="true">' + axis +
      '</div><div class="donation-chart-plot" style="--career-count:' + report.length + '">' + groups +
      '</div></div></div><div class="donation-legend donation-chart-legend">' + legend + '</div>';
  }

  function renderOperation(state) {
    const sealed = state.sealed === true;
    byId('reception-workspace').hidden = sealed;
    byId('reception-sealed').hidden = !sealed;
    if (isGoldDesk) {
      const claims = state.qrClaims;
      UI.renderWhenChanged('estado-dorados', claims.map(function (gold) { return [gold.slot, gold.canjeado]; }), function (element) {
        element.innerHTML = claims.map(function (gold) {
          return '<span class="badge ' + (gold.canjeado ? 'warn' : 'ok') + '">QR ' + gold.slot + ' · ' + (gold.canjeado ? 'Canjeado' : 'Sin canjear') + '</span>';
        }).join('');
      });
      updateGoldReceipt(claims);
    }
  }

  function updateGoldReceipt(claims) {
    if (!displayedGoldClaim) return;
    const claim = claims.find(function (gold) { return gold.slot === displayedGoldClaim.slot; });
    if (!claim || (claim.canjeado && (!claim.primer_boleto || displayedGoldClaim.tickets.includes(claim.primer_boleto)))) return;
    displayedGoldClaim = null;
    byId('chk-result').textContent = 'Este canje se reinició. Sus boletos de QR fueron retirados.';
  }

  function studentIdentity(person) {
    const details = [person.cedula, Store.carrera(person.carrera).nombre, Store.cicloNombre(person.ciclo)];
    return '<strong>' + esc(person.nombre || 'Estudiante') + '</strong><small>' + esc(details.filter(Boolean).join(' · ')) + '</small>';
  }

  function setupWallEditor() {
    const form = byId('form-wall');
    const fields = byId('wall-fields');
    const message = byId('wall-mensaje');
    const status = byId('wall-status');
    const retry = byId('wall-retry');
    const save = byId('wall-save');
    const updateCounter = UI.bindCounter(message, byId('wall-mensaje-counter'), 140);
    let selected;
    let savedMessage;
    let lastSubmitted = null;
    let loading = false;
    let saving = false;

    function showStatus(text, error = false) {
      status.textContent = text;
      status.classList.toggle('pin-error', error);
    }

    function showSavedMessage() {
      message.value = savedMessage || '';
      updateCounter();
      byId('wall-hint').textContent = savedMessage ? 'Este es el mensaje confirmado en Recepción. Las correcciones pasan por revisión.' :
        'Aún no hay un mensaje confirmado. Puedes enviar el primero a revisión.';
      fields.hidden = fields.disabled = false;
    }

    function updateControls() {
      const text = message.value.trim();
      message.readOnly = loading || saving;
      lookup.change.disabled = saving;
      retry.disabled = loading || saving;
      save.disabled = fields.disabled || message.readOnly || !text || text === savedMessage || text === lastSubmitted;
    }

    async function loadMessage(person, focus) {
      selected = person;
      loading = true;
      retry.hidden = true;
      updateControls();
      showStatus('Cargando el mensaje…');
      try {
        const result = await Store.receptionWall(person.cedula);
        if (selected !== person) return;
        savedMessage = result.message;
        showStatus('');
        showSavedMessage();
        if (focus && document.activeElement === lookup.change) message.focus();
      } catch (error) {
        if (selected !== person) return;
        showStatus(error.message || 'No se pudo cargar el mensaje del estudiante.', true);
        retry.hidden = false;
      } finally {
        if (selected === person) {
          loading = false;
          updateControls();
        }
      }
    }

    const lookup = UI.bindPersonLookup('wall', {
      searchPeople: Store.searchAccreditedStudents,
      renderIdentity: studentIdentity,
      onSelect: function (person, focus) {
        if (focus) byId('wall-change').focus();
        loadMessage(person, focus);
      },
      onClear: function () {
        selected = null;
        savedMessage = null;
        lastSubmitted = null;
        loading = false;
        message.value = '';
        updateCounter();
        showStatus('');
        retry.hidden = true;
        fields.hidden = fields.disabled = true;
        updateControls();
      }
    });
    retry.onclick = function () {
      lookup.change.focus();
      loadMessage(selected, true);
    };
    message.addEventListener('input', updateControls);
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!selected || save.disabled) return;
      const payload = { cedula: selected.cedula, message: message.value.trim() };
      saving = true;
      updateControls();
      retry.hidden = true;
      showStatus('Enviando a revisión…');
      try {
        await Store.action('wall_submit', payload, true);
        lastSubmitted = payload.message;
        showStatus('Mensaje enviado. Quedó pendiente de revisión.');
      } catch (error) {
        showStatus(error.message || 'No se pudo enviar el mensaje a revisión.', true);
        retry.hidden = false;
      } finally {
        saving = false;
        updateControls();
      }
    });

    return function updateReviewedMessage(submission, result, verified) {
      if (selected?.cedula !== submission.cedula || loading || saving) return;
      const draft = message.value.trim();
      const canRefresh = draft === savedMessage || draft === lastSubmitted || (!draft && !savedMessage);
      if (lastSubmitted === submission.message) lastSubmitted = null;
      if (verified) {
        savedMessage = submission.message;
        if (canRefresh) showSavedMessage();
      }
      if (canRefresh || draft === submission.message) {
        showStatus(result.status === 'approved' ? 'Mensaje aprobado.' : 'Mensaje descartado.');
      }
      updateControls();
    };
  }

  function renderWallQueue(state) {
    const pending = state.wallPending || [];
    UI.renderWhenChanged('wall-review-list', [pending, state.sealed, [...wallReviewing]], function (list) {
      list.innerHTML = pending.map(function (entry) {
        const identity = entry.accredited ? entry.nombre + ' · ' + entry.cedula :
          entry.cedula ? 'Acreditación pendiente · ' + entry.cedula : 'Sin cédula';
        const disabled = wallReviewing.has(entry.id) ? ' disabled' : '';
        const canVerify = entry.accredited && !state.sealed;
        const approvalLabel = canVerify ? 'Aprobar sin boleto' : 'Aprobar';
        return `<article class="timeline-step wall-review-entry" data-wall-id="${esc(entry.id)}">
          <p class="hint">${esc(identity)}</p>
          <p class="wall-message-text">${esc(entry.message)}</p>
          <div class="row">
            ${canVerify ? '<button class="btn small primary" type="button" data-wall-decision="verify"' + disabled + '>Verificar y aprobar</button>' : ''}
            ${entry.accredited ? '<button class="btn small" type="button" data-wall-decision="approve"' + disabled + '>' + approvalLabel + '</button>' : ''}
            <button class="btn small ghost" type="button" data-wall-decision="reject"${disabled}>Descartar</button>
          </div>
        </article>`;
      }).join('') || '<p class="empty">Aún no hay mensajes pendientes.</p>';
    });
  }

  function setupWallReview(updateEditor) {
    const feedback = byId('wall-review-status');
    byId('wall-review-list').addEventListener('click', async function (event) {
      const button = event.target.closest('[data-wall-decision]');
      const entry = button && (Store.get().wallPending || []).find(function (item) {
        return item.id === button.closest('[data-wall-id]').dataset.wallId;
      });
      if (!entry || wallReviewing.has(entry.id)) return;
      const action = button.dataset.wallDecision;
      const verified = action === 'verify';
      if (verified && !await UI.confirm({
        title: 'Confirmar identidad y aprobar',
        message: 'Verifica la credencial del estudiante y confirma que este sea su mensaje. Si aún le falta el boleto base, se asignará al aprobar.',
        accept: 'Confirmar y aprobar'
      })) return;
      wallReviewing.add(entry.id);
      renderWallQueue(Store.get());
      feedback.classList.remove('pin-error');
      feedback.textContent = 'Guardando revisión…';
      try {
        const result = await Store.action('wall_review', { id: entry.id, decision: action === 'reject' ? 'reject' : 'approve', verified }, true);
        if (result.receipt) showReceipt(result.receipt);
        feedback.textContent = result.status === 'rejected' ? 'Mensaje descartado.' :
          result.receipt ? 'Mensaje aprobado. Se asignó el boleto base.' : 'Mensaje aprobado.';
        updateEditor(entry, result, verified);
      } catch (error) {
        feedback.classList.add('pin-error');
        feedback.textContent = error.message;
      } finally {
        wallReviewing.delete(entry.id);
        renderWallQueue(Store.get());
      }
    });
  }

  function setupDonation() {
    const form = byId('form-donation');
    const status = byId('don-result');
    for (const id of ['don-caramelos', 'don-juguetes', 'don-viveres']) {
      UI.bindIntegerInput(byId(id));
    }
    form.addEventListener('submit', function (event) {
      const data = {
        carrera: value('don-carrera'),
        ciclo: value('don-ciclo'),
        paralelo: value('don-paralelo'),
        caramelos: Number(value('don-caramelos')),
        juguetes: Number(value('don-juguetes')),
        viveres: Number(value('don-viveres'))
      };
      if (data.caramelos + data.juguetes + data.viveres === 0) {
        event.preventDefault();
        status.classList.add('pin-error');
        status.textContent = 'Ingresa al menos una cantidad mayor que cero.';
        byId('don-juguetes').focus();
        return;
      }
      status.classList.remove('pin-error');
      status.textContent = '';
      UI.submit(event, 'donate', data, true, function () {
        form.reset();
        const course = [Store.carrera(data.carrera).nombre, Store.cicloNombre(data.ciclo), 'paralelo ' + data.paralelo];
        status.textContent = 'Donación registrada para ' + course.join(' · ') + '.';
      });
    });
  }

  function normalizeGoldCode(raw) {
    return raw.replace(/\p{Dash_Punctuation}/gu, '-').replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  }

  function setupGold() {
    const codeInput = byId('oro-codigo');
    const documentInput = byId('oro-cedula');
    const error = byId('oro-codigo-error');
    UI.bindStudentDocument(documentInput, byId('oro-cedula-hint'));
    UI.bindPersonLookup('oro', {
      inputId: documentInput.id,
      searchPeople: Store.searchAccreditedStudents,
      renderIdentity: studentIdentity,
      onSelect: function (person) {
        documentInput.value = person.cedula;
        documentInput.dispatchEvent(new Event('input', { bubbles: true }));
        byId('oro-declaracion').focus();
      }
    });
    UI.bindFilteredText(codeInput, normalizeGoldCode);
    function clearCodeError(event) {
      if (event.isComposing) return;
      codeInput.removeAttribute('aria-invalid');
      error.hidden = true;
    }
    codeInput.addEventListener('input', clearCodeError);
    codeInput.addEventListener('compositionend', clearCodeError);
    bind('form-gold', 'redeem', function () {
      const code = normalizeGoldCode(codeInput.value).replace(/-/g, '');
      const match = /^(?:CIYAORO0[1-3])?([A-F0-9]{10})$/.exec(code);
      if (!match) {
        codeInput.setAttribute('aria-invalid', 'true');
        error.hidden = false;
        error.textContent = /^DORADO[0-9]/.test(code)
          ? 'Ese es un código de prueba. Usa el código que muestra el QR Dorado impreso.'
          : 'Revisa los 10 caracteres del código de la captura.';
        codeInput.focus();
        return null;
      }
      return { cedula: value('oro-cedula'), code: match[1], confirmed: checked('oro-declaracion') };
    });
  }

  function setupCareerRecords() {
    const openRecords = UI.bindCareerRecords(byId('ranking-recepcion'), {
      load: Store.receptionCareerRecords,
      includeDetails: true,
      focusFallback: byId('export-ranking')
    });
    const requested = params.get('carrera');
    if (Data.carreras.some(function (career) { return career.id === requested; })) {
      openRecords(requested);
    }
  }

  function setupWallExport() {
    const button = byId('export-wall');
    const status = byId('wall-export-status');
    const labels = { approved: 'Aprobado', pending: 'Pendiente', rejected: 'Descartado', superseded: 'Reemplazado', saved: 'Guardado' };
    button.addEventListener('click', async function () {
      button.disabled = true;
      status.hidden = false;
      status.classList.remove('pin-error');
      status.textContent = 'Preparando el Excel…';
      try {
        const messages = await Store.receptionWallExport();
        if (!messages.length) {
          status.textContent = 'Aún no hay mensajes guardados.';
          return;
        }
        const rows = [['Nombre', 'Carrera', 'Ciclo', 'Mensaje', 'Estado', 'Fecha de envío']];
        for (const entry of messages) {
          rows.push([entry.nombre, entry.carrera, Store.cicloNombre(entry.ciclo), entry.message,
            labels[entry.status], entry.submitted_at ? UI.dateTime(entry.submitted_at) : '']);
        }
        const file = XLSX.workbook(rows, [29, 28, 16, 62, 18, 22], 'Muro de la Empatía');
        UI.download('ciya2026-mensajes-del-muro.xlsx', file, XLSX.mime);
        status.textContent = 'Archivo preparado con ' + messages.length + ' mensajes.';
      } catch (error) {
        status.classList.add('pin-error');
        status.textContent = 'No se pudo descargar el Excel. ' + error.message;
      } finally {
        button.disabled = false;
      }
    });
  }

  function donationExportRows(ranking) {
    const rows = UI.donationReportRows(ranking).map(function (row) {
      return [row.nombre, row.juguetes, row.caramelos, row.viveres];
    });
    return [['Carrera', 'Juguetes', 'Fundas de caramelos', 'Víveres'], ...rows];
  }

  function setupOverview() {
    setupWallExport();
    setupCareerRecords();
    byId('export-ranking').onclick = function () {
      UI.download('ciya2026-aportes.csv', UI.csv(donationExportRows(Store.ranking())), 'text/csv;charset=utf-8');
    };
    byId('export-donation-report').onclick = function () {
      const ranking = Store.get().ranking;
      if (!ranking.length) return;
      const file = XLSX.workbook(donationExportRows(ranking), [30, 14, 22, 14], 'Donaciones por carrera');
      UI.download('ciya2026-donaciones-por-carrera.xlsx', file, XLSX.mime);
    };
    byId('export-top-donation-course').onclick = function () {
      const courses = Store.get().topDonationCourses;
      if (!courses?.length) return;
      const rows = [topCourseColumns, ...topCourseRows(courses)];
      const file = XLSX.workbook(rows, [30, 17, 12, 14, 22, 14, 12], 'Curso con mayor aporte');
      UI.download('ciya2026-curso-mayor-aporte.xlsx', file, XLSX.mime);
    };
  }

  async function init() {
    if (!isGoldDesk && mode === 'canjear') {
      location.replace('canje.html');
      return;
    }
    if (!isGoldDesk && (mode === 'muro' || mode === 'acreditar')) {
      location.replace('recepcion.html#muro');
      return;
    }
    if (!Store.configured()) {
      location.replace('index.html');
      return;
    }
    mount();
    UI.initNav(scope);
    if (!await UI.requireAccount(scope, UI.panels[scope].label)) {
      byId('locked').hidden = false;
      return;
    }
    await Store.init(scope);
    if (operation) operation.setup();
    else setupWallReview(setupWallEditor());
    Store.subscribe(operation ? renderOperation : renderOverview);
    byId('panel').hidden = false;
    if (!operation) {
      setupOverview();
      if (location.hash === '#muro') byId('wall-heading').focus();
    }
  }

  window.CIYA_RECEPCION = { mount, init };
  init();
})();
