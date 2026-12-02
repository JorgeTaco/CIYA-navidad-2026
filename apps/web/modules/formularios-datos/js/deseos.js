(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const XLSX = window.CIYA_XLSX;
  const esc = UI.escapeHtml;
  const canModerate = Boolean(document.getElementById('deseos-root'));
  const careerNames = new Map(Data.carreras.flatMap(function (career) {
    return [[career.id, career.nombre], [searchText(career.nombre), career.nombre]];
  }));
  let wishFilter = canModerate ? 'pending' : 'all';
  let wishQuery = '';

  function sectionTemplate() {
    return `
      <section class="section" id="buzon-registrados" aria-labelledby="deseos-wishes-title">
        <div class="section-head">
          <div>
            <h2 id="deseos-wishes-title" tabindex="-1">${canModerate ? 'Buzón “Compilando Deseos 2027”' : 'Mensajes del Buzón 2027'}</h2>
            ${canModerate ? '<p class="muted">Las frases aprobadas se publican en el Buzón del Portal.</p>' : ''}
          </div>
          <div class="row">
            <button class="btn primary small" type="button" id="export-todos" disabled>Descargar todos en Excel</button>
            <button class="btn small ghost" type="button" id="export-aprobados" disabled>Descargar aprobados en Excel</button>
          </div>
        </div>
        <div class="card">
          <div class="wish-filters">
            <div class="chips" role="group" aria-label="Filtrar deseos por estado">
              <button class="chip${wishFilter === 'pending' ? ' active' : ''}" type="button" data-wish-filter="pending" aria-pressed="${wishFilter === 'pending'}">Pendientes (0)</button>
              <button class="chip" type="button" data-wish-filter="approved" aria-pressed="false">Aprobados</button>
              <button class="chip${wishFilter === 'all' ? ' active' : ''}" type="button" data-wish-filter="all" aria-pressed="${wishFilter === 'all'}">Todos</button>
            </div>
            <div class="wish-search">
              <label for="wish-search">Buscar por nombre o frase</label>
              <input id="wish-search" type="search">
            </div>
          </div>
          <div id="lista-deseos"></div>
        </div>
        ${canModerate ? `<dialog class="card discard-wish-dialog" id="discard-wish-dialog" aria-labelledby="discard-wish-title" aria-describedby="discard-wish-question">
            <h2 id="discard-wish-title">Descartar mensaje</h2>
            <p id="discard-wish-question">¿Estás seguro de que deseas descartar este mensaje?</p>
            <p class="pin-error" id="discard-wish-error" role="alert" hidden></p>
            <div class="row end">
              <button class="btn ghost" id="discard-wish-cancel" type="button" autofocus>Cancelar</button>
              <button class="btn danger" id="discard-wish-confirm" type="button">Descartar mensaje</button>
            </div>
        </dialog>` : ''}
      </section>`;
  }

  function mount() {
    document.getElementById('deseos-root').innerHTML = `
      <div class="section-head">
        <div><span class="kicker">Curaduría del Buzón</span><h1>Compilando Deseos 2027</h1></div>
      </div>
      <div id="locked" hidden><p class="empty">Esta vista privada requiere una cuenta de curaduría del Buzón.</p></div>
      <div id="panel" hidden>${sectionTemplate()}</div>`;
  }

  function groupWishes(wishes) {
    const groups = new Map(Data.carreras.map(function (career) { return [career.nombre, []]; }));
    for (const wish of wishes.slice().reverse()) {
      const rawArea = String(wish.carrera ?? '').trim();
      const area = careerNames.get(searchText(rawArea)) || rawArea || 'Sin carrera o área';
      if (!groups.has(area)) groups.set(area, []);
      groups.get(area).push(wish);
    }
    return Array.from(groups).filter(function ([, group]) { return group.length > 0; });
  }

  function exportDeseos(onlyApproved) {
    const wishes = Store.get().deseos.filter(function (wish) { return !onlyApproved || wish.aprobado; });
    const rows = [['Carrera / Área', 'Nombre', 'Rol', 'Frase', 'Estado', 'Fecha']];
    for (const [area, group] of groupWishes(wishes)) {
      for (const wish of group) {
        rows.push([area, wish.nombre, wish.rol, wish.frase, wish.aprobado ? 'Aprobado' : 'Pendiente', UI.dateTime(wish.creado)]);
      }
    }
    const filename = onlyApproved ? 'ciya2026-deseos-aprobados.xlsx' : 'ciya2026-deseos-todos.xlsx';
    UI.download(filename, XLSX.workbook(rows, [29, 32, 16, 64, 16, 22], 'Deseos 2027'), XLSX.mime);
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
    if (!canModerate) return;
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
    list.innerHTML = wishes.length ? groupWishes(wishes).map(function ([area, group]) {
      return `<section class="wish-group"><div class="row">
        <h3>${esc(area)}</h3><span class="muted">${group.length} ${group.length === 1 ? 'mensaje' : 'mensajes'}</span>
      </div>${group.map(function (wish) {
        return `<article class="timeline-step wish-entry">
          <div class="grow">
            <strong>${esc(wish.nombre)}</strong>
            <span class="badge">${esc(wish.rol)}</span>
            <span class="badge ${wish.aprobado ? 'ok' : 'warn'}">${wish.aprobado ? 'Aprobado' : 'Pendiente'}</span>
            <p class="wish-message">“${esc(wish.frase)}”</p>
            <small>${esc(UI.dateTime(wish.creado))}</small>
          </div>
          ${canModerate ? `<div class="row">
            ${wish.aprobado ? '' : '<button class="btn small" type="button" data-moderate="approve" data-id="' + esc(wish.id) + '">Aprobar</button>'}
            <button class="btn small danger" type="button" data-moderate="discard" data-id="${esc(wish.id)}">Descartar</button>
          </div>` : ''}
        </article>`;
      }).join('')}</section>`;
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
    const wishes = state.deseos || [];
    document.getElementById('export-todos').disabled = wishes.length === 0;
    document.getElementById('export-aprobados').disabled = !wishes.some(function (wish) { return wish.aprobado; });
    renderWishReview(wishes);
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

  window.CIYA_DESIOS = { mount, init, sectionTemplate, setup };
  if (canModerate) init();
})();
