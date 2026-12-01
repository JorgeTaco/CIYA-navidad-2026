(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const esc = UI.escapeHtml;
  const byId = function (id) { return document.getElementById(id); };
  const value = function (id) { return byId(id).value.trim(); };
  const checked = function (id) { return byId(id).checked; };
  const operations = [
    { id: 'acreditar', label: 'Acreditar', title: 'Acreditación presencial', template: checkinTemplate, setup: setupCheckin },
    { id: 'donar', label: 'Donar', title: 'Registrar una donación', template: donationTemplate, setup: setupDonation },
    { id: 'canjear', label: 'Canjear', title: 'Validar QR Dorado', template: goldTemplate, setup: setupGold }
  ];
  const mode = new URLSearchParams(location.search).get('modo');
  const operation = operations.find(function (item) { return item.id === mode; });
  const prefillKey = 'ciya:recepcion:prefill';
  const documentPattern = /^[0-9]{10}$/;
  const donationTypes = { juguete: 'Juguete funcional', caramelos: 'Funda de caramelos' };
  const receiptStatus = {
    pending: 'Correo pendiente',
    sending: 'Correo en proceso',
    accepted: 'Correo aceptado por el proveedor',
    failed: 'No se pudo enviar el correo. Copia el comprobante para entregarlo.',
    uncertain: 'Envío sin confirmación. Entrega el comprobante en pantalla y revisa el panel de Recepción.'
  };
  let displayedReceipt;
  let displayedGoldSlot;
  let changingReception = false;

  function selectOptions(items) {
    return items.map(function (item) {
      return '<option value="' + esc(item.id) + '">' + esc(item.nombre) + '</option>';
    }).join('');
  }

  function checkinTemplate() {
    const careers = selectOptions(Data.carreras);
    return `
      <form class="card" id="form-checkin" aria-labelledby="reception-title">
        <p class="hint">Verifica la identidad y matrícula del estudiante.</p>
        <div class="field"><label for="chk-nombre">Nombre completo</label><input id="chk-nombre" maxlength="120" required autocomplete="name"></div>
        <div class="form-row">
          <div class="grow field">
            <label for="chk-cedula">Cédula</label>
            <input id="chk-cedula" required inputmode="numeric" pattern="[0-9]{10}" aria-describedby="chk-cedula-hint">
            <p class="hint" id="chk-cedula-hint"></p>
          </div>
          <div class="grow field"><label for="chk-carrera">Carrera</label><select id="chk-carrera" required>${careers}</select></div>
        </div>
        <div class="donor-history" id="chk-donation-history" aria-live="polite" hidden></div>
        <div class="form-row">
          <div class="grow field"><label for="chk-ciclo">Ciclo</label><select id="chk-ciclo" required>${selectOptions(Data.ciclos)}</select></div>
          <div class="grow field"><label for="chk-email">Correo para el comprobante</label><input id="chk-email" type="email" maxlength="254" required></div>
        </div>
        <div class="field">
          <label for="chk-muro">Mensaje verificado en el Muro de la Empatía (opcional)</label>
          <textarea class="wall-message" id="chk-muro" rows="5" maxlength="140" aria-describedby="chk-muro-hint chk-muro-counter"></textarea>
          <p class="hint" id="chk-muro-hint">Hasta 140 caracteres. El mensaje verificado otorga el boleto base.</p>
          <p class="hint character-counter" id="chk-muro-counter"></p>
        </div>
        <label><input id="chk-confirm" type="checkbox" required> Identidad y elegibilidad verificadas en persona</label>
        <button class="btn primary wide" type="submit">Acreditar y emitir comprobante</button>
      </form>
      <details class="card wall-confirmation">
        <summary>Modificar mensaje del Muro de la Empatía</summary>
        <form id="form-wall">
          ${UI.personLookupTemplate('wall')}
          <p class="hint student-search-status" id="wall-status" role="status"></p>
          <button class="btn ghost" id="wall-retry" type="button" hidden>Volver a cargar el mensaje</button>
          <fieldset class="reception-fields" id="wall-fields" disabled hidden>
            <div class="field">
              <label for="wall-mensaje">Mensaje verificado</label>
              <textarea class="wall-message" id="wall-mensaje" rows="5" maxlength="140" required aria-describedby="wall-hint wall-mensaje-counter"></textarea>
              <p class="hint" id="wall-hint"></p>
              <p class="hint character-counter" id="wall-mensaje-counter"></p>
            </div>
            <button class="btn primary wide" id="wall-save" type="submit" disabled>Guardar mensaje</button>
          </fieldset>
        </form>
      </details>`;
  }

  function donationTemplate() {
    return `
      <form class="card" id="form-donation" aria-labelledby="reception-title">
        ${UI.personLookupTemplate('don', { missing: '<button class="btn ghost" id="don-missing" type="button" hidden>Persona sin acreditar</button>' })}
        <fieldset class="reception-fields" id="don-fields" disabled hidden>
          <p class="hint">Juguete funcional y completo o funda industrial sellada de al menos 200 g. Cada aporte debe llevar un mensaje de empatía.</p>
          <div class="form-row">
            <div class="grow field"><label for="don-tipo">Tipo</label><select id="don-tipo"><option value="juguete">Juguete funcional</option><option value="caramelos">Funda de caramelos</option></select></div>
            <div class="grow field"><label for="don-cantidad">Cantidad</label><input id="don-cantidad" type="number" inputmode="numeric" min="1" max="1000" value="1" required></div>
          </div>
          <div class="field"><label for="don-carrera">Carrera beneficiada</label><select id="don-carrera" required><option value="">Selecciona una carrera</option>${selectOptions(Data.carreras)}</select></div>
          <label><input id="don-confirm" type="checkbox" required> Aporte válido con mensaje de empatía</label>
          <button class="btn primary wide" type="submit">Contabilizar donación</button>
        </fieldset>
      </form>
      <dialog class="card donor-dialog" id="don-register" aria-labelledby="don-register-title" aria-describedby="don-register-help">
        <h2 id="don-register-title">Primero hay que acreditar al estudiante</h2>
        <p id="don-register-help">Registra el ingreso en Acreditar. Después podrás buscar al estudiante y contabilizar su donación.</p>
        <div class="donor-dialog-actions">
          <button class="btn primary" id="don-accredit" type="button">Ir a Acreditar</button>
          <button class="btn ghost" id="don-back" type="button" autofocus>Volver a la búsqueda</button>
        </div>
      </dialog>`;
  }

  function goldTemplate() {
    return `
      <form class="card" id="form-gold" aria-labelledby="reception-title">
        <p class="hint">Verifica la captura del QR Dorado y la credencial estudiantil. El canje está disponible hasta el sellado de recepción.</p>
        <div class="field">
          <label for="oro-codigo">Código de canje</label>
          <input id="oro-codigo" required autocomplete="off" autocapitalize="characters" spellcheck="false"
            aria-describedby="oro-codigo-ayuda oro-codigo-error">
          <p class="hint" id="oro-codigo-ayuda">Ingresa el código de la captura, por ejemplo CIYA-ORO-01.</p>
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
    const links = [{ href: 'recepcion.html', label: 'Resumen', active: !operation }].concat(
      operations.map(function (item) {
        return { href: 'recepcion.html?modo=' + item.id, label: item.label, active: item === operation };
      })
    );
    return `<nav class="reception-nav" aria-label="Operaciones de recepción">
      ${links.map(function (link) {
        return '<a class="btn ' + (link.active ? 'primary' : 'ghost') + '" href="' + link.href + '"' +
          (link.active ? ' aria-current="page"' : '') + '>' + link.label + '</a>';
      }).join('')}
    </nav>`;
  }

  function operationTemplate() {
    return `
      <div class="card" id="reception-sealed" role="status" hidden>
        <p>Recepción está sellada. Puedes abrirla de nuevo desde <a href="recepcion.html">Resumen</a>.</p>
      </div>
      <section class="reception-workspace" id="reception-workspace" aria-labelledby="reception-title">
        ${operation.template()}
      </section>
      <section class="card receipt-card" id="receipt-card" aria-labelledby="receipt-heading" hidden>
        <h2 id="receipt-heading">Último comprobante</h2>
        <div id="chk-result" tabindex="-1" aria-live="polite"></div>
      </section>`;
  }

  function recordList(id, title, icon) {
    return `
      <details class="card record-list record-list-${id}">
        <summary class="record-summary">
          <span class="feature-icon">${UI.icon(icon)}</span>
          <span class="record-title">${title}</span>
          <span class="record-count" id="count-${id}">—</span>
          <span class="record-chevron" aria-hidden="true"></span>
        </summary>
        <div class="record-content" id="lista-${id}"></div>
      </details>`;
  }

  function overviewTemplate() {
    return `
      <section class="section">
        <div class="section-head"><div><span class="kicker">En vivo</span><h2>Copa Solidaria Inter-Carreras</h2></div><button class="btn small" id="export-ranking">Descargar ranking CSV</button></div>
        <div class="card" id="ranking-recepcion"></div>
        <dialog class="card career-records-dialog" id="career-records-dialog" aria-labelledby="career-records-title">
          <header class="career-records-header">
            <div class="row between">
              <h3 id="career-records-title"></h3>
              <form method="dialog"><button class="btn small" type="submit" autofocus>Cerrar</button></form>
            </div>
            <div class="row" id="career-records-switch" role="group" aria-label="Tipo de registro" hidden>
              <button class="btn small" type="button" data-career-view="attendees" aria-pressed="false" aria-controls="career-registered">Registrados</button>
              <button class="btn small" type="button" data-career-view="donors" aria-pressed="false" aria-controls="career-donors">Donantes</button>
            </div>
          </header>
          <div class="career-records-content">
            <p class="hint" id="career-records-status" role="status"></p>
            <button class="btn small" id="career-records-retry" type="button" hidden>Reintentar</button>
            <section id="career-registered" data-career-panel="attendees" aria-label="Asistentes registrados" hidden></section>
            <section id="career-donors" data-career-panel="donors" aria-label="Donantes de la carrera" hidden></section>
          </div>
        </dialog>
      </section>
      <section class="section reception-records" aria-label="Registros de recepción">
        ${recordList('asistentes', 'Asistentes registrados', 'groups')}
        ${recordList('donaciones', 'Donaciones registradas', 'favorite')}
      </section>
      <section class="section card">
        <div class="row between">
          <div><h3>Cierre de recepción</h3><p class="muted">Al cerrar se genera el respaldo local de la ruleta y el ranking.</p></div>
          <div class="row">
            <button class="btn danger" id="btn-cerrar" type="button" disabled>Marcar cierre de recepción</button>
            <button class="btn primary" id="btn-abrir" type="button" hidden disabled>Abrir recepción</button>
          </div>
        </div>
        <p id="estado-cierre" role="status"></p>
      </section>`;
  }

  function template(title) {
    return `
      <div class="section-head reception-heading">
        <h1 id="reception-title">${title}</h1>
      </div>
      <div id="locked" hidden><p class="empty">Inicia sesión con una cuenta de recepción.</p></div>
      <div id="panel" hidden>
        ${navigationTemplate()}
        ${operation ? operationTemplate() : overviewTemplate()}
      </div>`;
  }

  function mount() {
    const root = byId('recepcion-root');
    const title = operation ? operation.title : 'Recepción solidaria';
    root.classList.toggle('reception-operation', Boolean(operation));
    root.innerHTML = template(title);
    document.title = title + ' | CIYA Navidad 2026';
  }

  function paintMailStatus(state) {
    const status = byId('receipt-status');
    if (status && displayedReceipt) {
      const nextStatus = receiptStatus[state.receipts[displayedReceipt]];
      if (nextStatus || !status.textContent) status.textContent = nextStatus || receiptStatus.pending;
    }
  }

  function showReceipt(result) {
    displayedReceipt = result.id;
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
      '</p><p id="receipt-status"></p><div class="receipt-actions"><button class="btn small" id="copy-receipt" type="button">Copiar comprobante</button></div>';
    byId('copy-receipt').onclick = function () { UI.copy(text); };
    if (result.id) {
      paintMailStatus(Store.get());
    } else {
      byId('receipt-status').textContent = 'Comprobante en pantalla. El correo se emite al acreditar el ingreso.';
    }
  }

  function openOperation(nextMode, cedula) {
    if (documentPattern.test(cedula)) {
      try { sessionStorage.setItem(prefillKey, JSON.stringify({ mode: nextMode, cedula })); } catch {}
    }
    location.assign('recepcion.html?modo=' + nextMode);
  }

  function takePrefill() {
    try {
      const prefill = JSON.parse(sessionStorage.getItem(prefillKey));
      if (prefill?.mode === mode) {
        sessionStorage.removeItem(prefillKey);
        if (documentPattern.test(prefill.cedula)) return prefill.cedula;
      }
    } catch {}
    return '';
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
        displayedGoldSlot = action === 'redeem' ? Number(data.code.slice(-2)) : null;
        showReceipt(result);
        form.reset();
        if (completed) completed(data);
        if (form.getClientRects().length) byId('chk-result').focus();
        UI.toast('Operación registrada.');
      });
      if (busyControl) busyControl.disabled = false;
    });
  }

  function renderOverview(state) {
    UI.renderWhenChanged('ranking-recepcion', state.ranking, function (element) {
      if (state.ranking.length) UI.renderRanking('ranking-recepcion', Store.ranking(), function (career) {
        return '<button class="btn small" type="button" data-career-records="' + esc(career.id) +
          '" aria-haspopup="dialog" aria-controls="career-records-dialog" aria-label="Ver registros de ' +
          esc(career.nombre) + '">Ver registros</button>';
      });
      else element.textContent = 'Marcador aún no disponible.';
    });
    const attendees = state.attendees.filter(function (person) { return person.checked_in_at; });
    UI.renderWhenChanged('lista-asistentes', attendees, function (element) {
      element.innerHTML = UI.table(['Estudiante', 'Cédula', 'Carrera', 'Ciclo', 'Acreditación'], attendees.map(function (person) {
        return [esc(person.nombre), esc(person.cedula), esc(Store.carrera(person.carrera).nombre),
          esc(Store.cicloNombre(person.ciclo) || '—'), esc(UI.dateTime(person.checked_in_at))];
      }), true);
    });
    UI.renderWhenChanged('lista-donaciones', state.donations, function (element) {
      element.innerHTML = UI.table(['Donante', 'Carrera', 'Tipo', 'Cantidad', 'Puntos'], state.donations.map(function (item) {
        return [esc(item.nombre || item.cedula), esc(Store.carrera(item.carrera).nombre), esc(item.tipo), item.cantidad, item.puntos];
      }), true);
    });
    UI.renderWhenChanged('count-asistentes', state.counts.attendees ?? null, function (element) {
      element.textContent = state.counts.attendees ?? '—';
    });
    UI.renderWhenChanged('count-donaciones', state.counts.donations ?? null, function (element) {
      element.textContent = state.counts.donations ?? '—';
    });
    renderReceptionClosure(state);
  }

  function renderReceptionClosure(state) {
    const sealed = state.sealed === true;
    const close = byId('btn-cerrar');
    const reopen = byId('btn-abrir');
    close.hidden = sealed;
    close.disabled = sealed || changingReception;
    reopen.hidden = !sealed;
    reopen.disabled = !sealed || !state.sealedAt || changingReception;
    const message = !sealed ? 'Recepción está abierta. Puedes registrar información o confirmar el cierre en cualquier fecha.' :
      state.sealedAt ? 'Recepción está sellada. El respaldo está disponible en Escenario.' :
        'Recepción está sellada. La reapertura requiere la migración 0018 en Supabase.';
    UI.renderWhenChanged('estado-cierre', message, function (element) { element.textContent = message; });
  }

  function renderOperation(state) {
    const sealed = state.sealed === true;
    byId('reception-workspace').hidden = sealed;
    byId('reception-sealed').hidden = !sealed;
    const registerDialog = byId('don-register');
    if (sealed && registerDialog?.open) registerDialog.close();
    if (operation.id === 'canjear') {
      byId('estado-dorados').innerHTML = state.qrClaims.map(function (gold) {
        return '<span class="badge ' + (gold.canjeado ? 'warn' : 'ok') + '">QR ' + gold.slot + ' · ' + (gold.canjeado ? 'Canjeado' : 'Sin canjear') + '</span>';
      }).join('');
      if (state.qrClaims.some(function (gold) { return gold.slot === displayedGoldSlot && !gold.canjeado; })) {
        displayedGoldSlot = null;
        displayedReceipt = null;
        byId('chk-result').textContent = 'Este canje se reinició. Sus boletos de QR fueron retirados.';
      }
    }
    paintMailStatus(state);
  }

  function bindFilteredText(input, normalize, max = Infinity) {
    let previousValue = '';

    input.addEventListener('beforeinput', function (event) {
      if (event.isComposing || !event.inputType.startsWith('insert')) return;
      const data = event.data ?? event.dataTransfer?.getData('text/plain');
      if (!data) return;
      const insertion = normalize(data);
      const selectionLength = input.selectionEnd - input.selectionStart;
      if (!insertion || input.value.length - selectionLength + insertion.length > max) event.preventDefault();
    });

    function normalizeValue(event) {
      if (event?.isComposing) return;
      const { value: raw, selectionStart, selectionEnd, selectionDirection } = input;
      const filtered = normalize(raw);
      const next = filtered.length <= max ? filtered : previousValue;
      if (next !== raw) {
        input.value = next;
        input.setSelectionRange(
          normalize(raw.slice(0, selectionStart)).length,
          normalize(raw.slice(0, selectionEnd)).length,
          selectionDirection
        );
      }
      previousValue = next;
    }

    input.addEventListener('input', normalizeValue);
    input.addEventListener('compositionend', normalizeValue);
    input.form.addEventListener('reset', function () { setTimeout(normalizeValue, 0); });
    normalizeValue();
  }

  function setupStudentDocument(input, hint) {
    bindFilteredText(input, function (raw) { return raw.replace(/\D/g, ''); }, 10);
    let checkedFormat = false;

    function update(event) {
      if (event?.isComposing) return;
      const digits = input.value;
      const valid = documentPattern.test(digits);
      if (checkedFormat && !valid) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');

      const missing = 10 - digits.length;
      if (valid) hint.textContent = '10 dígitos válidos';
      else if (!digits || missing <= 0) hint.textContent = 'Escribe exactamente 10 dígitos.';
      else hint.textContent = missing === 1 ? 'Falta 1 dígito' : 'Faltan ' + missing + ' dígitos';
    }

    function validate() {
      checkedFormat = true;
      update();
    }

    input.addEventListener('input', update);
    input.addEventListener('compositionend', update);
    input.addEventListener('blur', validate);
    input.addEventListener('invalid', validate);
    input.form.addEventListener('reset', function () {
      setTimeout(function () {
        checkedFormat = false;
        update();
      }, 0);
    });
    update();
  }

  function setupCheckin() {
    const input = byId('chk-cedula');
    const history = byId('chk-donation-history');
    input.value = takePrefill();
    setupStudentDocument(input, byId('chk-cedula-hint'));
    UI.bindCounter(byId('chk-muro'), byId('chk-muro-counter'), 140);
    let historyRequest = 0;
    async function showDonationHistory(event) {
      if (event?.isComposing) return;
      const request = ++historyRequest;
      const cedula = input.value.trim();
      history.hidden = true;
      history.replaceChildren();
      if (!documentPattern.test(cedula)) return;
      try {
        const donations = await Store.donationHistory(cedula);
        if (request !== historyRequest || !donations.length) return;
        history.innerHTML = '<strong>Donaciones ya registradas</strong><ul>' + donations.map(function (item) {
          return '<li>' + esc(donationTypes[item.tipo]) + ' · ' + esc(Store.carrera(item.carrera).nombre) +
            ' · Cantidad ' + esc(item.cantidad) + '</li>';
        }).join('') + '</ul>';
      } catch {
        if (request !== historyRequest) return;
        history.textContent = 'No se pudieron consultar las donaciones previas.';
      }
      history.hidden = false;
    }
    input.addEventListener('input', showDonationHistory);
    input.addEventListener('compositionend', showDonationHistory);
    input.form.addEventListener('reset', function () { setTimeout(showDonationHistory, 0); });
    showDonationHistory();
    bind('form-checkin', 'checkin', function () {
      return { cedula: value('chk-cedula'), nombre: value('chk-nombre'), email: value('chk-email'),
        carrera: value('chk-carrera'), ciclo: value('chk-ciclo'), wall: value('chk-muro'), confirmed: checked('chk-confirm') };
    }, function (data) {
      const actions = byId('chk-result').querySelector('.receipt-actions');
      if (!actions) return;
      const donateButton = document.createElement('button');
      donateButton.className = 'btn ghost';
      donateButton.type = 'button';
      donateButton.textContent = 'Registrar donación de este estudiante';
      donateButton.onclick = function () { openOperation('donar', data.cedula); };
      actions.append(donateButton);
    });
    setupWallEditor();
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

    function showSavedMessage() {
      message.value = savedMessage || '';
      updateCounter();
      byId('wall-hint').textContent = savedMessage ? 'Hasta 140 caracteres.' :
        'Aún no hay un mensaje registrado. Al guardarlo se asignará el boleto base.';
      fields.hidden = fields.disabled = false;
      updateSaveButton();
    }

    function updateSaveButton() {
      const text = message.value.trim();
      save.disabled = fields.disabled || message.readOnly || !text || text === savedMessage;
    }

    async function loadMessage(person, focus) {
      selected = person;
      retry.hidden = true;
      status.textContent = 'Cargando el mensaje…';
      try {
        const result = await Store.receptionWall(person.cedula);
        if (selected !== person) return;
        savedMessage = result.message;
        status.textContent = '';
        showSavedMessage();
        if (focus && document.activeElement === lookup.change) message.focus();
      } catch {
        if (selected !== person) return;
        status.textContent = 'No se pudo cargar el mensaje del estudiante.';
        retry.hidden = false;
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
        message.value = '';
        updateCounter();
        status.textContent = '';
        retry.hidden = true;
        fields.hidden = fields.disabled = true;
      }
    });
    retry.onclick = function () {
      lookup.change.focus();
      loadMessage(selected, true);
    };
    message.addEventListener('input', updateSaveButton);
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!selected || save.disabled) return;
      const payload = { cedula: selected.cedula, wall: message.value.trim(), previous_wall: savedMessage };
      message.readOnly = true;
      lookup.change.disabled = true;
      status.textContent = '';
      await UI.submit(event, 'wall', payload, true, function (result) {
        savedMessage = result.message;
        status.textContent = result.receipt ? 'Mensaje guardado y boleto base asignado.' : 'Mensaje actualizado.';
        showSavedMessage();
        if (result.receipt) {
          displayedGoldSlot = null;
          showReceipt(result.receipt);
        }
      });
      message.readOnly = false;
      lookup.change.disabled = false;
      updateSaveButton();
    });
  }

  function setupDonation() {
    const fields = byId('don-fields');
    const dialog = byId('don-register');
    UI.bindIntegerInput(byId('don-cantidad'));
    let selected;
    const lookup = UI.bindPersonLookup('don', {
      searchPeople: Store.searchAccreditedStudents,
      renderIdentity: studentIdentity,
      onSelect: function (person, focus) {
        selected = person;
        fields.hidden = fields.disabled = false;
        byId('don-carrera').value = person.carrera || '';
        if (focus) byId('don-tipo').focus();
      },
      onClear: function () {
        selected = null;
        fields.hidden = fields.disabled = true;
      },
      onMissing: function () {
        if (!dialog.open && !byId('reception-workspace').hidden) dialog.showModal();
      },
      prefill: takePrefill()
    });
    byId('don-accredit').onclick = function () { openOperation('acreditar', UI.personSearchTerm(lookup.input.value)); };
    byId('don-back').onclick = function () { dialog.close(); };
    dialog.addEventListener('close', function () {
      if (!byId('reception-workspace').hidden) lookup.input.focus();
    });
    bind('form-donation', 'donate', function () {
      if (!selected) return null;
      return { cedula: selected.cedula, tipo: value('don-tipo'), cantidad: Number(value('don-cantidad')),
        carrera: value('don-carrera'), confirmed: checked('don-confirm') };
    }, lookup.clearSelection, lookup.change);
  }

  function normalizeGoldCode(raw) {
    return raw.replace(/\p{Dash_Punctuation}/gu, '-').replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
  }

  function setupGold() {
    const codeInput = byId('oro-codigo');
    const documentInput = byId('oro-cedula');
    const error = byId('oro-codigo-error');
    setupStudentDocument(documentInput, byId('oro-cedula-hint'));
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
    bindFilteredText(codeInput, normalizeGoldCode);
    function clearCodeError(event) {
      if (event.isComposing) return;
      codeInput.removeAttribute('aria-invalid');
      error.hidden = true;
    }
    codeInput.addEventListener('input', clearCodeError);
    codeInput.addEventListener('compositionend', clearCodeError);
    bind('form-gold', 'redeem', function () {
      const code = normalizeGoldCode(codeInput.value).replace(/-/g, '');
      const match = /^CIYAORO(0[1-3])$/.exec(code);
      if (!match) {
        codeInput.setAttribute('aria-invalid', 'true');
        error.hidden = false;
        error.textContent = /^DORADO[0-9]/.test(code)
          ? 'Ese es un código de prueba. Usa el código que muestra el QR Dorado impreso.'
          : 'Revisa que el código sea CIYA-ORO-01, CIYA-ORO-02 o CIYA-ORO-03.';
        codeInput.focus();
        return null;
      }
      return { cedula: value('oro-cedula'), code: 'CIYA-ORO-' + match[1], confirmed: checked('oro-declaracion') };
    });
  }

  async function changeReception(action, message, nextButton) {
    changingReception = true;
    renderReceptionClosure(Store.get());
    let succeeded = false;
    try {
      await action();
      succeeded = true;
      UI.toast(message);
    } catch (error) {
      UI.toast(error.message, 'bad');
    } finally {
      changingReception = false;
      renderReceptionClosure(Store.get());
      if (succeeded && !nextButton.disabled) nextButton.focus();
    }
  }

  function setupCareerRecords() {
    const ranking = byId('ranking-recepcion');
    const dialog = byId('career-records-dialog');
    const status = byId('career-records-status');
    const retry = byId('career-records-retry');
    const controls = byId('career-records-switch');
    const views = Array.from(controls.querySelectorAll('[data-career-view]'));
    const panels = Array.from(dialog.querySelectorAll('[data-career-panel]'));
    let active;

    function showView(type) {
      for (const button of views) {
        const current = button.dataset.careerView === type;
        button.setAttribute('aria-pressed', String(current));
        button.classList.toggle('primary', current);
      }
      for (const panel of panels) panel.hidden = panel.dataset.careerPanel !== type;
      dialog.scrollTop = 0;
    }

    async function loadRecords(selection) {
      controls.hidden = retry.hidden = true;
      showView(null);
      status.textContent = 'Consultando registros…';
      try {
        const { attendees, donors } = await Store.receptionCareerRecords(selection.id);
        if (active !== selection || !dialog.open) return;
        byId('career-registered').innerHTML = attendees.length ?
          UI.table(['Estudiante', 'Cédula', 'Ciclo', 'Acreditación'], attendees.map(function (person) {
            return [esc(person.nombre), esc(person.cedula), esc(Store.cicloNombre(person.ciclo) || '—'),
              esc(UI.dateTime(person.checked_in_at))];
          }), true) : '<p class="empty">Aún no hay asistentes registrados en esta carrera.</p>';
        byId('career-donors').innerHTML = donors.length ?
          '<p class="hint">Aportes registrados a favor de esta carrera.</p>' +
          UI.table(['Donante', 'Cédula', 'Juguetes', 'Fundas', 'Puntos'], donors.map(function (person) {
            return [esc(person.nombre || 'Sin nombre registrado'), esc(person.cedula), esc(person.juguetes),
              esc(person.caramelos), esc(person.puntos)];
          }), true) : '<p class="empty">Aún no hay donantes para esta carrera.</p>';
        controls.querySelector('[data-career-view="attendees"]').textContent = 'Registrados (' + attendees.length + ')';
        controls.querySelector('[data-career-view="donors"]').textContent = 'Donantes (' + donors.length + ')';
        status.textContent = '';
        controls.hidden = false;
        showView('attendees');
      } catch {
        if (active !== selection || !dialog.open) return;
        status.textContent = 'No se pudieron consultar los registros de esta carrera.';
        retry.hidden = false;
      }
    }

    ranking.addEventListener('click', function (event) {
      const button = event.target.closest('[data-career-records]');
      if (!button) return;
      const id = button.dataset.careerRecords;
      active = { id, button };
      byId('career-records-title').textContent = Store.carrera(id).nombre;
      dialog.showModal();
      loadRecords(active);
    });
    for (const button of views) {
      button.addEventListener('click', function () { showView(button.dataset.careerView); });
    }
    retry.addEventListener('click', function () { if (active) loadRecords(active); });
    dialog.addEventListener('close', function () {
      if (!active || dialog.open) return;
      const trigger = active.button.isConnected ? active.button :
        Array.from(ranking.querySelectorAll('[data-career-records]')).find(function (button) {
          return button.dataset.careerRecords === active.id;
        });
      (trigger || byId('export-ranking')).focus();
      active = null;
    });
  }

  function setupOverview() {
    setupCareerRecords();
    const close = byId('btn-cerrar');
    const reopen = byId('btn-abrir');
    close.onclick = async function () {
      if (close.disabled) return;
      const accepted = await UI.confirm({
        title: 'Sellar la recepción',
        message: 'Se cerrará el registro y se generará un respaldo para Escenario.',
        accept: 'Sellar recepción',
        danger: true
      });
      if (!accepted) return;
      const attempt = Store.newRequestId();
      changeReception(function () { return Store.action('seal', { attempt }, true); }, 'Recepción sellada.', reopen);
    };
    reopen.onclick = async function () {
      if (reopen.disabled) return;
      const accepted = await UI.confirm({
        title: 'Abrir Recepción',
        message: 'Se habilitarán los registros. Al cerrar de nuevo, descarga el respaldo actualizado para Escenario.',
        accept: 'Abrir recepción'
      });
      if (!accepted) return;
      const sealedAt = Store.get().sealedAt;
      changeReception(function () { return Store.reopenReception(sealedAt); }, 'Recepción abierta. Los registros están habilitados.', close);
    };
    byId('export-ranking').onclick = function () {
      const rows = Store.ranking().map(function (r) { return [r.puesto, r.nombre, r.puntos, r.juguetes, r.caramelos, r.total, r.donantes]; });
      rows.unshift(['Puesto', 'Carrera', 'Puntos', 'Juguetes', 'Fundas', 'Total', 'Donantes únicos']);
      UI.download('ciya2026-ranking.csv', UI.csv(rows), 'text/csv;charset=utf-8');
    };
  }

  async function init() {
    if (!Store.configured()) {
      location.replace('index.html');
      return;
    }
    mount();
    UI.initNav('recepcion');
    if (!await UI.requireAccount('recepcion', 'Panel de recepción')) {
      byId('locked').hidden = false;
      return;
    }
    await Store.init('recepcion');
    if (operation) {
      operation.setup();
      Store.subscribe(renderOperation);
    } else {
      setupOverview();
      Store.subscribe(renderOverview);
    }
    byId('panel').hidden = false;
  }

  window.CIYA_RECEPCION = { mount, init };
  init();
})();
