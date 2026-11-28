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
    uncertain: 'Envío sin confirmación. Revisa el registro de Brevo y usa el comprobante en pantalla.'
  };
  let displayedReceipt;
  let displayedGoldSlot;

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
          <div class="grow field"><label for="chk-cedula">Cédula</label><input id="chk-cedula" required inputmode="numeric" pattern="[0-9]{10}"></div>
          <div class="grow field"><label for="chk-carrera">Carrera</label><select id="chk-carrera" required>${careers}</select></div>
        </div>
        <div class="donor-history" id="chk-donation-history" aria-live="polite" hidden></div>
        <div class="form-row">
          <div class="grow field"><label for="chk-ciclo">Ciclo</label><select id="chk-ciclo" required>${selectOptions(Data.ciclos)}</select></div>
          <div class="grow field"><label for="chk-email">Correo para el comprobante</label><input id="chk-email" type="email" maxlength="254" required></div>
        </div>
        <div class="field"><label for="chk-muro">Mensaje verificado en el Muro de la Empatía</label><input id="chk-muro" maxlength="140"></div>
        <label><input id="chk-confirm" type="checkbox" required> Identidad y elegibilidad verificadas en persona</label>
        <button class="btn primary wide" type="submit">Acreditar y emitir comprobante</button>
      </form>
      <details class="card wall-confirmation">
        <summary>Confirmar mensaje del muro después del ingreso</summary>
        <form id="form-wall">
          <div class="field"><label for="wall-cedula">Cédula acreditada</label><input id="wall-cedula" required inputmode="numeric" pattern="[0-9]{10}"></div>
          <div class="field"><label for="wall-mensaje">Mensaje verificado</label><input id="wall-mensaje" maxlength="140" required></div>
          <button class="btn primary wide" type="submit">Confirmar mensaje</button>
        </form>
      </details>`;
  }

  function donationTemplate() {
    return `
      <form class="card" id="form-donation" aria-labelledby="reception-title">
        <div id="don-lookup">
          <div class="field">
            <label for="don-search">Cédula o nombre del estudiante</label>
            <input id="don-search" type="search" maxlength="120" autocomplete="off" aria-describedby="don-search-hint">
            <p class="hint" id="don-search-hint">Escribe al menos 3 caracteres y elige a un estudiante acreditado.</p>
          </div>
          <p class="hint donor-search-status" id="don-search-status" role="status"></p>
          <ul class="donor-search-results" id="don-search-results" aria-label="Estudiantes encontrados" hidden></ul>
          <button class="btn ghost" id="don-missing" type="button" hidden>Persona sin acreditar</button>
        </div>
        <div class="donor-selected" id="don-selected" hidden>
          <div class="donor-identity" id="don-identity"></div>
          <button class="btn ghost" id="don-change" type="button">Cambiar estudiante</button>
        </div>
        <fieldset id="don-fields" disabled hidden>
          <p class="hint">Juguete funcional y completo o funda industrial sellada de al menos 200 g. Cada aporte debe llevar un mensaje de empatía.</p>
          <div class="form-row">
            <div class="grow field"><label for="don-tipo">Tipo</label><select id="don-tipo"><option value="juguete">Juguete funcional</option><option value="caramelos">Funda de caramelos</option></select></div>
            <div class="grow field"><label for="don-cantidad">Cantidad</label><input id="don-cantidad" type="number" min="1" max="1000" value="1" required></div>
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
        <div class="field"><label for="oro-cedula">Cédula del estudiante</label><input id="oro-cedula" inputmode="numeric" pattern="[0-9]{10}" required></div>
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
        <p>Recepción está sellada. Consulta los registros en <a href="recepcion.html">Resumen</a>.</p>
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
      </section>
      <section class="section reception-records" aria-label="Registros de recepción">
        ${recordList('asistentes', 'Asistentes registrados', 'groups')}
        ${recordList('donaciones', 'Donaciones registradas', 'favorite')}
      </section>
      <section class="section card">
        <div class="row between"><div><h3>Cierre de recepción</h3><p class="muted">Cuando termines de registrar los datos, marca el cierre para sellarlos y generar el respaldo local de la ruleta y el ranking.</p></div><button class="btn danger" id="btn-cerrar" disabled>Marcar cierre de recepción</button></div>
        <p id="estado-cierre"></p>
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
      '</p><p id="receipt-status"></p><button class="btn small" id="copy-receipt">Copiar comprobante</button>';
    byId('copy-receipt').onclick = function () { UI.copy(text); };
    paintMailStatus(Store.get());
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
    if (state.ranking.length) UI.renderRanking('ranking-recepcion', Store.ranking());
    else byId('ranking-recepcion').textContent = 'Marcador aún no disponible.';
    byId('count-asistentes').textContent = state.counts.attendees == null ? '—' : state.counts.attendees;
    byId('count-donaciones').textContent = state.counts.donations == null ? '—' : state.counts.donations;
    byId('lista-asistentes').innerHTML = UI.table(['Estudiante', 'Cédula', 'Carrera', 'Ciclo', 'Acreditación'],
      state.attendees.filter(function (person) { return person.checked_in_at; }).map(function (person) {
        return [esc(person.nombre), esc(person.cedula), esc(Store.carrera(person.carrera).nombre),
          esc(Store.cicloNombre(person.ciclo) || '—'), esc(UI.dateTime(person.checked_in_at))];
      }), true);
    byId('lista-donaciones').innerHTML = UI.table(['Donante', 'Carrera', 'Tipo', 'Cantidad', 'Puntos'],
      state.donations.map(function (item) {
        return [esc(item.nombre || item.cedula), esc(Store.carrera(item.carrera).nombre), esc(item.tipo), item.cantidad, item.puntos];
      }), true);
    const sealed = state.sealed === true;
    byId('estado-cierre').textContent = sealed ? 'Datos sellados. El respaldo está disponible en escenario.' :
      'Recepción está abierta. Puedes registrar información o confirmar el cierre en cualquier fecha.';
    byId('btn-cerrar').disabled = sealed;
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
        byId('chk-result').textContent = 'Este canje de prueba se reinició. Sus boletos de QR fueron retirados.';
      }
    }
    paintMailStatus(state);
  }

  function setupCheckin() {
    const input = byId('chk-cedula');
    const history = byId('chk-donation-history');
    let historyRequest = 0;
    async function showDonationHistory() {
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
    input.value = takePrefill();
    showDonationHistory();
    bind('form-checkin', 'checkin', function () {
      return { cedula: value('chk-cedula'), nombre: value('chk-nombre'), email: value('chk-email'),
        carrera: value('chk-carrera'), ciclo: value('chk-ciclo'), wall: value('chk-muro'), confirmed: checked('chk-confirm') };
    }, function (data) {
      showDonationHistory();
      const donateButton = document.createElement('button');
      donateButton.className = 'btn ghost small';
      donateButton.type = 'button';
      donateButton.textContent = 'Registrar donación';
      donateButton.onclick = function () { openOperation('donar', data.cedula); };
      byId('chk-result').append(donateButton);
    });
    bind('form-wall', 'checkin', function () {
      return { cedula: value('wall-cedula'), wall: value('wall-mensaje'), confirmOnly: true };
    });
  }

  function donorTerm(raw) {
    const term = raw.trim();
    return /^[0-9\s-]+$/.test(term) ? term.replace(/[\s-]/g, '') : term.replace(/\s+/g, ' ');
  }

  function donorIdentity(person) {
    const details = [person.cedula, Store.carrera(person.carrera).nombre, Store.cicloNombre(person.ciclo)];
    return '<strong>' + esc(person.nombre || 'Estudiante') + '</strong><small>' + esc(details.filter(Boolean).join(' · ')) + '</small>';
  }

  function setupDonation() {
    const input = byId('don-search');
    const results = byId('don-search-results');
    const status = byId('don-search-status');
    const missing = byId('don-missing');
    const fields = byId('don-fields');
    const change = byId('don-change');
    const dialog = byId('don-register');
    let selected;
    let timer;
    let searchRequest = 0;

    function resetSearch() {
      clearTimeout(timer);
      ++searchRequest;
      results.replaceChildren();
      results.hidden = true;
      status.textContent = '';
      missing.hidden = true;
    }

    function selectDonor(person, focus) {
      selected = person;
      resetSearch();
      byId('don-identity').innerHTML = donorIdentity(person);
      byId('don-lookup').hidden = true;
      byId('don-selected').hidden = false;
      fields.hidden = fields.disabled = false;
      byId('don-carrera').value = person.carrera || '';
      if (focus) byId('don-tipo').focus();
    }

    function clearDonor() {
      selected = null;
      resetSearch();
      byId('don-identity').replaceChildren();
      byId('don-selected').hidden = true;
      byId('don-lookup').hidden = false;
      fields.hidden = fields.disabled = true;
    }

    function showRegistration() {
      if (!dialog.open && !byId('reception-workspace').hidden) dialog.showModal();
    }

    async function search(term, request, prefill) {
      try {
        const people = await Store.searchAccreditedDonors(term);
        if (request !== searchRequest || term !== donorTerm(input.value)) return;
        if (!people.length) {
          status.textContent = 'No se encontraron estudiantes acreditados.';
          missing.hidden = false;
          if (documentPattern.test(term)) showRegistration();
          return;
        }
        if (prefill && people.length === 1 && people[0].cedula === term) {
          selectDonor(people[0], false);
          return;
        }
        status.textContent = people.length === 1 ? '1 estudiante encontrado.' : people.length + ' estudiantes encontrados.';
        if (people.length === 8) status.textContent = 'Mostrando hasta 8 coincidencias. Escribe más para precisar la búsqueda.';
        people.forEach(function (person) {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.className = 'donor-identity';
          button.type = 'button';
          button.innerHTML = donorIdentity(person);
          button.onclick = function () { selectDonor(person, true); };
          item.append(button);
          results.append(item);
        });
        results.hidden = false;
      } catch {
        if (request !== searchRequest) return;
        status.textContent = 'No se pudo consultar la acreditación. Revisa la conexión y vuelve a intentar.';
      }
    }

    function queueSearch(event) {
      resetSearch();
      const term = donorTerm(input.value);
      if (event.isComposing || term.length < 3) return;
      if (/^[0-9]+$/.test(term) && term.length > 10) {
        status.textContent = 'La cédula debe tener 10 dígitos.';
        return;
      }
      status.textContent = 'Buscando estudiantes acreditados…';
      const request = searchRequest;
      timer = setTimeout(function () { search(term, request, false); }, 250);
    }

    input.addEventListener('input', queueSearch);
    input.addEventListener('compositionend', queueSearch);
    input.addEventListener('keydown', function (event) {
      if (event.isComposing) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        if (results.hidden) queueSearch(event);
      }
      if (event.key === 'ArrowDown' && !results.hidden) {
        event.preventDefault();
        results.querySelector('button').focus();
      }
    });
    missing.onclick = showRegistration;
    byId('don-accredit').onclick = function () { openOperation('acreditar', donorTerm(input.value)); };
    byId('don-back').onclick = function () { dialog.close(); };
    dialog.addEventListener('close', function () {
      if (!byId('reception-workspace').hidden) input.focus();
    });
    change.onclick = function () {
      byId('form-donation').reset();
      clearDonor();
      input.focus();
    };
    bind('form-donation', 'donate', function () {
      if (!selected) return null;
      return { cedula: selected.cedula, tipo: value('don-tipo'), cantidad: Number(value('don-cantidad')),
        carrera: value('don-carrera'), confirmed: checked('don-confirm') };
    }, clearDonor, change);

    input.value = takePrefill();
    if (input.value) {
      status.textContent = 'Buscando estudiante acreditado…';
      search(input.value, searchRequest, true);
    }
  }

  function normalizeGoldCode(raw) {
    return raw.replace(/\s/g, '').toUpperCase();
  }

  function setupGold() {
    const codeInput = byId('oro-codigo');
    const error = byId('oro-codigo-error');
    function normalizeCodeInput(event) {
      if (event.isComposing) return;
      const { value: raw, selectionStart, selectionEnd, selectionDirection } = codeInput;
      const code = normalizeGoldCode(raw);
      if (code !== raw) {
        codeInput.value = code;
        codeInput.setSelectionRange(
          normalizeGoldCode(raw.slice(0, selectionStart)).length,
          normalizeGoldCode(raw.slice(0, selectionEnd)).length,
          selectionDirection
        );
      }
      codeInput.removeAttribute('aria-invalid');
      error.hidden = true;
    }
    codeInput.addEventListener('input', normalizeCodeInput);
    codeInput.addEventListener('compositionend', normalizeCodeInput);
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

  function setupOverview() {
    byId('btn-cerrar').onclick = async function (event) {
      if (!confirm('¿Sellar la recepción? Se cerrará el registro y se generará el respaldo final de Escenario.')) return;
      await UI.submit(event, 'seal', {}, true, function () { UI.toast('Recepción sellada.'); });
      renderOverview(Store.get());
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
