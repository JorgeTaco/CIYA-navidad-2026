(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const esc = UI.escapeHtml;
  const byId = function (id) { return document.getElementById(id); };
  const value = function (id) { return byId(id).value.trim(); };
  const checked = function (id) { return byId(id).checked; };
  const operations = [
    { id: 'donar', title: 'Registrar una donación', template: donationTemplate, setup: setupDonation },
    { id: 'canjear', title: 'Canje de QR Dorados', template: goldTemplate, setup: setupGold }
  ];
  const scope = byId('recepcion-root').dataset.panel || 'recepcion';
  const isGoldDesk = scope === 'canje';
  const params = new URLSearchParams(location.search);
  const mode = params.get('modo');
  const operation = operations.find(function (item) { return item.id === (isGoldDesk ? 'canjear' : mode); });
  let displayedGoldClaim;
  let changingReception = false;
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
        <p id="don-register-help">Pide al estudiante que se registre desde su dispositivo en el Portal. Después, vuelve a buscarlo para contabilizar su donación.</p>
        <div class="donor-dialog-actions">
          <a class="btn primary" href="portal.html#acreditacion" target="_blank" rel="noopener">Abrir acreditación del Portal</a>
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
        <p>Recepción está sellada.</p>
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
          <h3 id="wall-review-heading">Mensajes pendientes de revisión</h3>
          <p class="hint" id="wall-review-status" role="status"></p>
          <div id="wall-review-list"></div>
        </section>
      </section>
      <section class="section">
        <div class="section-head"><div><span class="kicker">En vivo</span><h2>Copa Solidaria Inter-Carreras</h2></div><button class="btn small" id="export-ranking">Descargar ranking CSV</button></div>
        <div class="card" id="ranking-recepcion"></div>
        ${UI.careerRecordsTemplate()}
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
        ${isGoldDesk ? '' : navigationTemplate()}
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
        showStatus(result.status === 'approved' ? 'Mensaje aprobado y publicado.' : 'Mensaje descartado.');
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
          result.receipt ? 'Mensaje publicado. Se asignó el boleto base.' : 'Mensaje publicado.';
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
      }
    });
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
    if (!await UI.requireAccount(scope, isGoldDesk ? 'Canje de QR Dorados' : 'Panel de recepción')) {
      byId('locked').hidden = false;
      return;
    }
    await Store.init('recepcion');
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
