(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const esc = UI.escapeHtml;
  let wishFilter = 'pending';
  let wishQuery = '';

  function template() {
    return `
      <div class="section-head">
        <div><span class="kicker">Curaduría del Buzón</span><h1>Compilando Deseos 2027</h1></div>
      </div>
      <div id="locked" hidden><p class="empty">Esta vista privada requiere una cuenta de curaduría del Buzón.</p></div>
      <div id="panel" hidden>
        <section class="section">
          <div class="section-head"><div><h2 id="deseos-wishes-title" tabindex="-1">Buzón “Compilando Deseos 2027”</h2><p class="muted">Revisa, aprueba o descarta las frases. Las aprobadas podrán proyectarse en la chocolatada y exportarse para redes de CIYA en enero.</p></div>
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
      </div>`;
  }

  function mount() {
    document.getElementById('deseos-root').innerHTML = template();
  }

  function exportDeseos(onlyApproved) {
    const rows = [['Nombre', 'Rol', 'Carrera/Área', 'Frase', 'Estado', 'Fecha']];
    Store.get().deseos.filter(function (d) { return !onlyApproved || d.aprobado; }).forEach(function (d) {
      rows.push([d.nombre, d.rol, d.carrera, d.frase, d.aprobado ? 'Aprobado' : 'Pendiente', UI.dateTime(d.creado)]);
    });
    UI.download(onlyApproved ? 'ciya2026-deseos-aprobados.csv' : 'ciya2026-deseos-todos.csv', UI.csv(rows), 'text/csv;charset=utf-8');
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
      restoreDialogFocus(trigger, 'deseos-wishes-title');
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
    setupWishReview();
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
    (restored || document.getElementById('deseos-wishes-title')).focus({ preventScroll: Boolean(restored) });
    if (restored && top >= 0 && top < window.innerHeight) {
      const shift = restored.getBoundingClientRect().top - top;
      if (shift) window.scrollBy({ top: shift, behavior: 'instant' });
    }
  }

  function render(state) {
    renderWishReview(state.deseos || []);
  }

  async function init() {
    if (!Store.configured()) {
      location.replace('index.html');
      return;
    }
    mount();
    UI.initNav('deseos');
    const ok = await UI.requireAccount('deseos', 'Deseos 2027');
    if (!ok) {
      document.getElementById('locked').hidden = false;
      return;
    }
    document.getElementById('panel').hidden = false;
    await Store.init('deseos');
    setup();
  }

  window.CIYA_DESIOS = { mount, init };
  init();
})();
