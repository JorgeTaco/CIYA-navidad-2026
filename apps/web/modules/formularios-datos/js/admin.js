(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const QRCode = window.CIYA_QR_CODE;
  const esc = UI.escapeHtml;
  const goldTestResetUi = window.CIYA_CONFIG.goldTestResetUi === true;
  let wishFilter = 'pending';
  let wishQuery = '';

  function template() {
    return `
      <div class="section-head">
        <div><span class="kicker">Docentes organizadores y Asociación Estudiantil</span><h1>Curaduría y Evaluación</h1></div>
      </div>
      <div id="locked" hidden><p class="empty">Esta vista privada requiere una cuenta de administración.</p></div>
      <div id="panel" hidden>
        <section class="section">
          <div class="section-head"><div><h2 id="admin-wishes-title" tabindex="-1">Buzón “Compilando Deseos 2027”</h2><p class="muted">Revisa, aprueba o descarta las frases. Las aprobadas podrán proyectarse en la chocolatada y exportarse para redes de CIYA en enero.</p></div>
            <div class="row"><button class="btn small" id="export-aprobados">Exportar aprobados CSV</button><button class="btn small ghost" id="export-todos">Exportar todos CSV</button></div>
          </div>
          <div class="card">
            <div class="wish-filters">
              <div class="chips" role="group" aria-label="Filtrar deseos por estado">
                <button class="chip active" type="button" data-wish-filter="pending" aria-pressed="true">Pendientes (0)</button>
                <button class="chip" type="button" data-wish-filter="approved" aria-pressed="false">Aprobados</button>
                <button class="chip" type="button" data-wish-filter="all" aria-pressed="false">Todos</button>
              </div>
              <div class="wish-search">
                <label for="wish-search">Buscar por nombre o frase</label>
                <input id="wish-search" type="search">
              </div>
            </div>
            <div id="lista-deseos"></div>
          </div>
          <dialog class="card discard-wish-dialog" id="discard-wish-dialog" aria-labelledby="discard-wish-title" aria-describedby="discard-wish-question">
            <h2 id="discard-wish-title">Descartar mensaje</h2>
            <p id="discard-wish-question">¿Estás seguro de que deseas descartar este mensaje?</p>
            <p class="pin-error" id="discard-wish-error" role="alert" hidden></p>
            <div class="row end">
              <button class="btn ghost" id="discard-wish-cancel" type="button" autofocus>Cancelar</button>
              <button class="btn danger" id="discard-wish-confirm" type="button">Descartar mensaje</button>
            </div>
          </dialog>
        </section>
        <section class="section grid cols-2">
          <form class="card" id="form-puerta">
            <h2>Evaluación de Puertas Decoradas</h2>
            <p class="muted">El jurado tiene prevista la evaluación el viernes 4 de diciembre, de 15:30 a 16:45. Matriz de 100 puntos.</p>
            <div class="field"><label for="puerta-carrera">Carrera evaluada</label><select id="puerta-carrera"></select></div>
            <div id="puerta-criterios"></div>
            <div class="field">
              <label for="puerta-notas">Observaciones</label>
              <textarea id="puerta-notas" maxlength="400" aria-describedby="puerta-notas-counter"></textarea>
              <p class="hint character-counter" id="puerta-notas-counter"></p>
            </div>
            <button class="btn primary wide" id="guardar-puerta" type="submit">Guardar evaluación</button>
          </form>
          <div class="card"><h3>Resultado de puertas</h3><div id="ranking-puertas"></div></div>
        </section>
        <section class="section card">
          <h2>Calificaciones de villancicos registradas</h2>
          <div id="lista-scores"></div>
        </section>
        <section class="section card" id="admin-gold">
          <h2 id="admin-gold-title" tabindex="-1">Impresión privada de los QR Dorados</h2>
          <p>Imprime los tres QR oficiales para colocarlos en la facultad. El primer escaneo reserva el código de canje. Mantén privado este listado.</p>
          <div class="row">
            <button class="btn" id="print-gold" type="button">Imprimir listado privado</button>
            ${goldTestResetUi ? '<button class="btn ghost" id="reset-gold-tests" type="button" aria-describedby="gold-test-reset-status" disabled>Reiniciar un QR Dorado</button>' : ''}
          </div>
          ${goldTestResetUi ? '<p class="hint" id="gold-test-reset-status" role="status">Comprobando si el reinicio está habilitado en la base conectada…</p>' : ''}
          ${goldTestResetUi ? `
            <dialog class="card gold-reset-dialog" id="gold-reset-dialog" aria-labelledby="gold-reset-title">
              <h2 id="gold-reset-title">Reiniciar un QR Dorado</h2>
              <div class="field">
                <label for="gold-reset-slot">QR Dorado</label>
                <select id="gold-reset-slot" aria-describedby="gold-reset-impact" autofocus></select>
              </div>
              <p class="muted" id="gold-reset-impact" aria-live="polite"></p>
              <p class="pin-error" id="gold-reset-error" role="alert" hidden></p>
              <div class="row end">
                <button class="btn ghost" id="gold-reset-cancel" type="button">Cancelar</button>
                <button class="btn danger" id="gold-reset-confirm" type="button" disabled>Confirmar reinicio</button>
              </div>
            </dialog>` : ''}
          <div class="grid auto gold-print-grid" id="gold-links"></div>
        </section>
        <section class="section card" id="admin-import" aria-labelledby="legacy-import-title">
          <h2 id="legacy-import-title">Importar respaldo de la primera versión</h2>
          <p>Recupera asistentes, donaciones, canjes, grupos de villancicos, deseos y evaluaciones desde un archivo JSON de la primera versión de CIYA Navidad.</p>
          <p class="hint">La importación se realiza una sola vez en una base de datos vacía, antes de sellar Recepción.</p>
          <ol>
            <li>Selecciona el archivo y pulsa <strong>Revisar archivo</strong> para ver el resumen de los datos.</li>
            <li>Marca solo las acreditaciones que ya se verificaron presencialmente. Los demás asistentes quedarán pendientes de acreditar.</li>
            <li>Pulsa <strong>Importar respaldo revisado</strong> para guardar los registros.</li>
          </ol>
          <div class="field">
            <label for="legacy-file">Archivo de respaldo de la primera versión (.json)</label>
            <input type="file" id="legacy-file" accept=".json,application/json" aria-describedby="legacy-file-help">
            <p class="hint" id="legacy-file-help">El respaldo sellado para la ruleta se carga en <strong>Escenario → Respaldo local</strong>.</p>
          </div>
          <button class="btn" id="legacy-preview">Revisar archivo</button>
          <div id="legacy-report" aria-live="polite"></div>
          <button class="btn primary" id="legacy-apply" hidden>Importar respaldo revisado</button>
        </section>
      </div>`;
  }

  function mount() {
    document.getElementById('admin-root').innerHTML = template();
  }

  function exportDeseos(OnlyApproved) {
    const rows = [['Nombre', 'Rol', 'Carrera/Área', 'Frase', 'Estado', 'Fecha']];
    Store.get().deseos.filter(function (d) { return !OnlyApproved || d.aprobado; }).forEach(function (d) {
      rows.push([d.nombre, d.rol, d.carrera, d.frase, d.aprobado ? 'Aprobado' : 'Pendiente', UI.dateTime(d.creado)]);
    });
    UI.download(OnlyApproved ? 'ciya2026-deseos-aprobados.csv' : 'ciya2026-deseos-todos.csv', UI.csv(rows), 'text/csv;charset=utf-8');
  }

  function setupImport() {
    let preview;
    const input = document.getElementById('legacy-file');
    const report = document.getElementById('legacy-report');
    const apply = document.getElementById('legacy-apply');

    function reset() {
      preview = null;
      report.replaceChildren();
      apply.hidden = true;
    }
    input.addEventListener('change', reset);
    document.getElementById('legacy-preview').onclick = async function () {
      reset();
      try {
        const file = input.files[0];
        if (!file) throw new Error('Selecciona un respaldo de la primera versión.');
        const backup = JSON.parse(await file.text());
        if (backup?.version === 2) {
          throw new Error('Carga el respaldo sellado de la ruleta desde Escenario → Respaldo local.');
        }
        if (!backup || !Array.isArray(backup.attendees)) {
          throw new Error('El archivo debe contener la lista de asistentes de la primera versión.');
        }
        const records = ['donations', 'groups', 'deseos', 'scores', 'puertas', 'qrClaims', 'muro', 'winners'];
        records.forEach(function (key) {
          if (backup[key] === undefined) backup[key] = [];
          if (!Array.isArray(backup[key])) throw new Error('Lista inválida en el respaldo: ' + key);
        });
        const ids = new Set();
        const emails = new Map();
        const checks = [];
        for (const person of backup.attendees) {
          const cedula = String(person.cedula == null ? '' : person.cedula).trim();
          if (!/^\d{10}$/.test(cedula) || ids.has(cedula)) throw new Error('Cédula inválida o duplicada: ' + cedula);
          ids.add(cedula);
          const email = String(person.email == null ? '' : person.email).trim().toLowerCase();
          if (email) emails.set(email, (emails.get(email) || 0) + 1);
          const label = document.createElement('label');
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.value = cedula;
          checkbox.disabled = !person.nombre || !email || !Data.carreras.some(function (career) { return career.id === person.carrera; });
          label.append(checkbox, ' ' + (person.nombre || 'Registro pendiente') + ' · ' + cedula);
          checks.push({ label, checkbox, email });
        }
        const donations = backup.donations;
        const claims = backup.qrClaims.filter(function (claim) { return claim.canjeado === true; });
        for (const item of [...donations, ...claims]) {
          if (!ids.has(String(item.cedula == null ? '' : item.cedula).trim())) throw new Error('Hay aportes o canjes sin asistente asociado.');
        }
        if (new Set(claims.map(function (claim) { return claim.codigo; })).size !== claims.length ||
          new Set(claims.map(function (claim) { return claim.cedula; })).size !== claims.length) {
          throw new Error('Hay canjes duplicados. Revisa el respaldo antes de continuar.');
        }
        const summary = document.createElement('p');
        summary.textContent = ids.size + ' asistentes, ' + donations.length + ' donaciones, ' + claims.length + ' canjes, ' +
          backup.groups.length + ' grupos y ' + backup.deseos.length + ' deseos. Marca solo los ingresos verificados.';
        report.append(summary);
        if (Array.from(emails.values()).some(function (count) { return count > 1; })) {
          const warning = document.createElement('p');
          warning.textContent = 'Hay correos repetidos. Solo se puede confirmar un registro por correo.';
          report.append(warning);
        }
        if (backup.groups.some(function (group) { return group.carreras && group.carreras.length > 1; })) {
          const warning = document.createElement('p');
          warning.textContent = 'Los grupos con varias carreras se importarán con la primera carrera registrada.';
          report.append(warning);
        }
        checks.forEach(function ({ label }) { report.append(label, document.createElement('br')); });
        preview = { backup, checks, id: Store.newRequestId() };
        apply.hidden = false;
      } catch (error) {
        report.textContent = error.message;
      }
    };

    apply.onclick = async function () {
      if (!preview) return;
      const verified = preview.checks.filter(function (entry) { return entry.checkbox.checked; });
      if (new Set(verified.map(function (entry) { return entry.email; })).size !== verified.length) {
        return UI.toast('Selecciona un solo registro por correo.', 'bad');
      }
      if (!confirm('¿Importar el archivo con ' + verified.length + ' acreditaciones verificadas?')) return;
      apply.disabled = true;
      try {
        await Store.importLegacy(preview.backup, verified.map(function (entry) { return entry.checkbox.value; }), preview.id);
        reset();
        input.value = '';
        UI.toast('Respaldo importado.');
      } catch (error) {
        UI.toast(error.message, 'bad');
      } finally {
        apply.disabled = false;
      }
    };
  }

  function findWishAction(list, wishId, action) {
    return Array.from(list.querySelectorAll('[data-moderate]')).find(function (button) {
      return button.dataset.id === wishId && button.dataset.moderate === action;
    });
  }

  function restoreDialogFocus(trigger, headingId) {
    const available = trigger?.isConnected && !trigger.disabled && trigger.getClientRects().length;
    (available ? trigger : document.getElementById(headingId)).focus();
  }

  function setupDiscardDialog() {
    const list = document.getElementById('lista-deseos');
    const dialog = document.getElementById('discard-wish-dialog');
    const error = document.getElementById('discard-wish-error');
    const cancelButton = document.getElementById('discard-wish-cancel');
    const confirmButton = document.getElementById('discard-wish-confirm');
    const discardSelector = '[data-moderate="discard"]';
    let wishId;
    let lastTrigger;

    list.addEventListener('click', function (event) {
      const trigger = event.target.closest(discardSelector);
      if (!trigger) return;
      lastTrigger = trigger;
      wishId = trigger.dataset.id;
      error.hidden = true;
      dialog.showModal();
    });
    cancelButton.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('cancel', function (event) {
      if (confirmButton.disabled) event.preventDefault();
    });
    dialog.addEventListener('close', function () {
      if (dialog.open) return;
      const trigger = lastTrigger?.isConnected ? lastTrigger : findWishAction(list, wishId, 'discard');
      restoreDialogFocus(trigger, 'admin-wishes-title');
      lastTrigger = null;
    });
    confirmButton.addEventListener('click', async function () {
      confirmButton.disabled = true;
      cancelButton.disabled = true;
      error.hidden = true;
      try {
        await Store.action('moderate', { id: wishId, decision: 'discard' }, true);
        dialog.close();
        UI.toast('Mensaje descartado.');
      } catch (failure) {
        error.textContent = failure.message;
        error.hidden = false;
      } finally {
        confirmButton.disabled = false;
        cancelButton.disabled = false;
        if (dialog.open) confirmButton.focus();
      }
    });
  }

  async function setupGoldTestReset() {
    const button = document.getElementById('reset-gold-tests');
    const status = document.getElementById('gold-test-reset-status');
    const dialog = document.getElementById('gold-reset-dialog');
    const select = document.getElementById('gold-reset-slot');
    const impact = document.getElementById('gold-reset-impact');
    const errorBox = document.getElementById('gold-reset-error');
    const confirmButton = document.getElementById('gold-reset-confirm');
    const cancelButton = document.getElementById('gold-reset-cancel');
    const labels = { available: 'Disponible', reserved: 'Reservado', claimed: 'Canjeado' };
    let slots = [];
    let enabled = false;
    let legacy = false;

    function selectedQr() {
      return slots.find(function (qr) { return String(qr.slot) === select.value; });
    }

    function showImpact() {
      const qr = selectedQr();
      confirmButton.disabled = cancelButton.disabled || !enabled || !qr || qr.status === 'available';
      if (!qr) {
        impact.textContent = 'Selecciona un QR reservado o canjeado.';
        return;
      }
      impact.textContent = 'QR Dorado ' + qr.slot + '. Se retirarán ' + qr.ticket_count +
        ' boletos de ese QR. Después tendrás que volver a escanear el QR impreso.';
    }

    function showCapability(capability) {
      enabled = capability.enabled === true;
      button.disabled = !enabled;
      if (!enabled) {
        status.textContent = capability.sealed || Store.get().sealed
          ? 'Recepción está sellada. El reinicio está disponible mientras siga abierta.'
          : 'El reinicio está desactivado en la base conectada. Verifica que se haya aplicado la migración 0017.';
      } else {
        status.textContent = legacy
          ? 'Esta base permite liberar reservas pendientes. Aplica la migración 0014 para reiniciar un canje individual.'
          : 'Selecciona un QR para liberar su reserva o corregir un canje.';
      }
      slots = capability.slots || [];
      select.innerHTML = '<option value="">Elige un QR Dorado</option>' + slots.map(function (qr) {
        return '<option value="' + esc(qr.slot) + '"' + (qr.status === 'available' ? ' disabled' : '') + '>QR Dorado ' +
          esc(qr.slot) + ' · ' + esc(labels[qr.status]) + '</option>';
      }).join('');
      select.disabled = !enabled;
      showImpact();
    }

    async function refreshCapability() {
      try {
        const capability = await Store.goldTestResetSlot();
        legacy = false;
        showCapability(capability);
        button.textContent = 'Reiniciar un QR Dorado';
      } catch (error) {
        if (error.code !== 'PGRST202') throw error;
        legacy = true;
        showCapability(await Store.goldTestReset(false));
        button.textContent = 'Liberar reservas pendientes';
      }
    }

    button.addEventListener('click', async function () {
      button.disabled = true;
      try {
        await refreshCapability();
        if (!enabled) return;
        if (legacy) {
          button.disabled = true;
          const result = await Store.goldTestReset(true);
          status.textContent = result.reset
            ? 'Reservas liberadas: ' + result.reset + '. Ya puedes volver a escanear esos QR.'
            : 'No hay reservas pendientes. Aplica la migración 0014 para reiniciar un canje individual.';
        } else {
          errorBox.hidden = true;
          dialog.showModal();
        }
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      } finally {
        if (enabled) button.disabled = false;
      }
    });
    select.addEventListener('change', function () {
      errorBox.hidden = true;
      showImpact();
    });
    cancelButton.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('cancel', function (event) {
      if (cancelButton.disabled) event.preventDefault();
    });
    dialog.addEventListener('close', function () {
      if (!dialog.open) restoreDialogFocus(button, 'admin-gold-title');
    });
    confirmButton.addEventListener('click', async function () {
      const qr = selectedQr();
      if (confirmButton.disabled || !qr) return;
      confirmButton.disabled = true;
      cancelButton.disabled = true;
      select.disabled = true;
      errorBox.hidden = true;
      try {
        const result = await Store.goldTestResetSlot(qr.slot, qr.revision);
        showCapability(result);
        dialog.close();
        const message = 'QR Dorado ' + result.reset_slot + ' reiniciado. Se retiraron ' +
          result.tickets_removed + ' boletos. Vuelve a escanear el QR impreso.';
        status.textContent = message;
        UI.toast(message);
      } catch (error) {
        try { await refreshCapability(); } catch {}
        errorBox.textContent = error.message;
        errorBox.hidden = false;
      } finally {
        cancelButton.disabled = false;
        select.disabled = !enabled;
        showImpact();
      }
    });

    try {
      await refreshCapability();
    } catch (error) {
      status.textContent = 'No se pudo comprobar el reinicio. ' + error.message;
      button.disabled = false;
    }
  }

  function searchText(value) {
    return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  }

  function setupWishReview() {
    const filters = Array.from(document.querySelectorAll('[data-wish-filter]'));
    filters.forEach(function (filter) {
      filter.addEventListener('click', function () {
        wishFilter = filter.dataset.wishFilter;
        filters.forEach(function (option) {
          const active = option === filter;
          option.setAttribute('aria-pressed', String(active));
          option.classList.toggle('active', active);
        });
        renderWishReview(Store.get().deseos);
      });
    });
    document.getElementById('wish-search').addEventListener('input', function (event) {
      wishQuery = searchText(event.target.value);
      renderWishReview(Store.get().deseos);
    });
    setupDiscardDialog();
    document.getElementById('lista-deseos').addEventListener('click', function (event) {
      const button = event.target.closest('[data-moderate="approve"]');
      if (!button) return;
      UI.submit(event, 'moderate', { id: button.dataset.id, decision: 'approve' }, true,
        function () { UI.toast('Decisión guardada.'); }, button);
    });
  }

  function setup() {
    UI.bindCounter(document.getElementById('puerta-notas'), document.getElementById('puerta-notas-counter'), 400);
    document.getElementById('puerta-carrera').innerHTML = Data.carreras.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.nombre) + '</option>';
    }).join('');
    document.getElementById('puerta-criterios').innerHTML = Data.criteriosPuertas.map(function (c) {
      return '<div class="field"><label for="puerta-' + c.id + '">' + esc(c.nombre) + ' (0–' + c.peso + ')</label>' +
        '<input id="puerta-' + c.id + '" type="number" inputmode="numeric" min="0" max="' + c.peso + '" value="0" required></div>';
    }).join('') + '<p><strong>Total: <span id="puerta-total">0</span> / 100</strong></p>';
    document.querySelectorAll('#puerta-criterios input').forEach(function (input) {
      UI.bindIntegerInput(input);
      input.addEventListener('input', function () {
        const total = Data.criteriosPuertas.reduce(function (sum, c) {
          return sum + Number(document.getElementById('puerta-' + c.id).value || 0);
        }, 0);
        document.getElementById('puerta-total').textContent = total;
      });
    });

    document.getElementById('form-puerta').addEventListener('submit', function (event) {
      const criterios = {};
      Data.criteriosPuertas.forEach(function (criterion) {
        criterios[criterion.id] = Number(document.getElementById('puerta-' + criterion.id).value);
      });
      UI.submit(event, 'door', { subject: document.getElementById('puerta-carrera').value, criterios,
        observaciones: document.getElementById('puerta-notas').value.trim() }, true,
        function () { UI.toast('Evaluación guardada.'); });
    });
    document.getElementById('print-gold').onclick = function () {
      document.body.classList.add('print-gold');
      window.print();
    };
    window.addEventListener('afterprint', function () { document.body.classList.remove('print-gold'); });
    setupImport();
    setupWishReview();
    if (goldTestResetUi) setupGoldTestReset();

    document.getElementById('export-aprobados').addEventListener('click', function () { exportDeseos(true); });
    document.getElementById('export-todos').addEventListener('click', function () { exportDeseos(false); });
    Store.subscribe(render);
  }

  function renderWishReview(wishes) {
    const pending = wishes.filter(function (wish) { return !wish.aprobado; });
    const label = 'Pendientes (' + pending.length + ')';
    const pendingButton = document.querySelector('[data-wish-filter="pending"]');
    if (pendingButton.textContent !== label) pendingButton.textContent = label;

    const byStatus = wishFilter === 'pending' ? pending :
      wishFilter === 'approved' ? wishes.filter(function (wish) { return wish.aprobado; }) : wishes;
    const visible = wishQuery ? byStatus.filter(function (wish) {
      return searchText(wish.nombre || '').includes(wishQuery) || searchText(wish.frase || '').includes(wishQuery);
    }) : byStatus;
    const emptyMessage = byStatus.length ? 'No hay frases que coincidan con la búsqueda.' : {
      pending: 'No hay frases pendientes.',
      approved: 'No hay frases aprobadas.',
      all: 'Aún no hay frases enviadas.'
    }[wishFilter];
    UI.renderWhenChanged('lista-deseos', [visible, emptyMessage], function (list) {
      renderWishes(list, visible, emptyMessage);
    });
  }

  function renderWishes(list, wishes, emptyMessage) {
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    const top = focused?.getBoundingClientRect().top;
    const scroll = list.scrollTop;
    list.innerHTML = wishes.length ? wishes.slice().reverse().map(function (d) {
      return '<div class="timeline-step" style="align-items:flex-start"><div class="grow"><strong>' + esc(d.nombre) + '</strong> <span class="badge">' + esc(d.rol) + '</span> ' +
        '<span class="badge">' + esc(d.carrera) + '</span> <span class="badge ' + (d.aprobado ? 'ok' : 'warn') + '">' + (d.aprobado ? 'Aprobado' : 'Pendiente') + '</span>' +
        '<p style="margin:0.4rem 0 0">“' + esc(d.frase) + '”</p><small>' + esc(UI.dateTime(d.creado)) + '</small></div>' +
        '<div class="row">' + (d.aprobado ? '' : '<button class="btn small" type="button" data-moderate="approve" data-id="' + esc(d.id) + '">Aprobar</button>') +
        '<button class="btn small danger" type="button" data-moderate="discard" data-id="' + esc(d.id) + '">Descartar</button></div></div>';
    }).join('') : '<p class="empty">' + esc(emptyMessage) + '</p>';

    list.scrollTop = scroll;
    if (!focused) return;
    const restored = findWishAction(list, focused.dataset.id, focused.dataset.moderate);
    (restored || document.getElementById('admin-wishes-title')).focus({ preventScroll: Boolean(restored) });
    if (restored && top >= 0 && top < window.innerHeight) {
      const shift = restored.getBoundingClientRect().top - top;
      if (shift) window.scrollBy({ top: shift, behavior: 'instant' });
    }
  }

  function renderGold(container, links) {
    container.innerHTML = links.map(function (gold) {
      const url = new URL('qr.html#dorado=' + gold.secret, location.href).href;
      const title = 'QR Dorado ' + gold.slot;
      let qr = '<p class="muted">No se pudo generar este QR.</p>';
      try {
        qr = QRCode.toSvg(url, { label: 'Código oficial del ' + title, margin: 4 });
      } catch {}
      return `<article class="card gold-print-card">
        <h3>${esc(title)}</h3>
        ${qr}
      </article>`;
    }).join('');
  }

  function renderDoors(container, doors) {
    const puestos = doors.slice().sort(function (a, b) { return b.total - a.total; });
    container.innerHTML = puestos.length ? puestos.map(function (p, index) {
      const carrera = Store.carrera(p.carrera);
      return '<div class="ranking-row"><div class="ranking-head"><span>' + (index + 1) + '. ' + esc(carrera.nombre) + '</span><strong>' + Number(p.total) + '/100</strong></div>' +
        '<div class="bar"><span style="width:' + Number(p.total) + '%;--bar-color:' + carrera.color + '"></span></div>' +
        (p.observaciones ? '<small>' + esc(p.observaciones) + '</small>' : '') + '</div>';
    }).join('') : '<p class="empty">Sin evaluaciones registradas.</p>';
  }

  function render(state) {
    renderWishReview(state.deseos);
    const goldLinks = state.goldLinks || [];
    UI.renderWhenChanged('gold-links', goldLinks, function (element) { renderGold(element, goldLinks); });
    UI.renderWhenChanged('ranking-puertas', state.puertas, function (element) { renderDoors(element, state.puertas); });
    const groups = new Map(state.groups.map(function (g) { return [g.id, g.nombre]; }));
    const rows = state.scores.map(function (s) {
      return [esc(groups.get(s.grupoId) || 'Grupo'), Number(s.criterios?.creatividad || 0), Number(s.criterios?.musical || 0),
        Number(s.criterios?.escena || 0), Number(s.aplauso || 0), Number(s.total) + '/100'];
    });
    UI.renderWhenChanged('lista-scores', rows, function (element) {
      element.innerHTML = UI.table(['Grupo', 'Creatividad', 'Musical', 'Escena', 'Aplauso', 'Total'], rows);
    });
  }

  async function init() {
    if (!Store.configured()) {
      location.replace('index.html');
      return;
    }
    mount();
    UI.initNav('admin');
    const ok = await UI.requireAccount('admin', 'Panel administrativo');
    if (!ok) {
      document.getElementById('locked').hidden = false;
      return;
    }
    document.getElementById('panel').hidden = false;
    await Store.init('admin');
    setup();
  }

  window.CIYA_ADMIN = { mount, init };
  init();
})();
