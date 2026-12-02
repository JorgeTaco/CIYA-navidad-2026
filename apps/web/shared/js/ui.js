(function () {
  const Store = window.CIYA_STORE;
  const PANELS = {
    asistente: {
      id: 'portal',
      label: 'Portal',
      shortLabel: 'Portal',
      href: 'portal.html',
      actor: 'Estudiantes y Docentes (Asistentes)',
      description: 'Mar de Linternas, concurso de villancicos y Buzón 2027.'
    },
    recepcion: {
      id: 'recepcion',
      label: 'Recepción',
      shortLabel: 'Recepción',
      href: 'recepcion.html',
      symbol: 'groups',
      actor: 'Equipo de Recepción (Industrial)',
      description: 'Muro de la Empatía, donaciones por carrera y cierre de recepción.'
    },
    donaciones: {
      id: 'donaciones',
      label: 'Donaciones',
      href: 'recepcion.html?modo=donar',
      symbol: 'favorite',
      description: 'Registro de juguetes, fundas de caramelos y víveres por curso.'
    },
    canje: {
      id: 'canje',
      label: 'Canje de QR Dorados',
      href: 'canje.html',
      symbol: 'qr_code_scanner',
      description: 'Validación de códigos de canje y asignación de boletos.'
    },
    escenario: {
      id: 'escenario',
      label: 'Escenario',
      shortLabel: 'Escenario',
      href: 'escenario.html',
      symbol: 'dashboard',
      actor: 'Producción / Escenario (Sistemas y Software)',
      description: 'Ranking en vivo, concurso de villancicos, Encendido 5 en 1 (local/offline) y Gran Ruleta Digital.'
    },
    admin: {
      id: 'admin',
      label: 'Administración',
      shortLabel: 'Administración',
      href: 'admin.html',
      symbol: 'admin_panel_settings',
      actor: 'Docentes Organizadores y Asociación (Jurado)',
      description: 'Evaluación de puertas decoradas, inscripciones de villancicos y puntajes.'
    },
    rutaqr: {
      id: 'rutaqr',
      label: 'Ruta Tecnológica QR',
      href: 'qr.html',
      symbol: 'qr_code_scanner',
      requiredRole: 'admin',
      description: 'Consulta las ubicaciones e imprime los códigos de la ruta y los QR Dorados.'
    },
    deseos: {
      id: 'deseos',
      label: 'Deseos 2027',
      shortLabel: 'Deseos',
      href: 'deseos.html',
      symbol: 'mark_email_unread',
      actor: 'Curaduría del Buzón (persona designada)',
      requiredRole: 'deseos',
      description: 'Aprobación, descarte y exportación de los mensajes del Buzón “Compilando Deseos 2027”.'
    }
  };
  const staffPanels = ['recepcion', 'donaciones', 'canje', 'escenario', 'admin', 'rutaqr', 'deseos'];
  const sessionMenuHref = 'index.html#acceso-panels';
  const sessionReturnLabel = 'Volver a Sesión activa';
  let lastNavActive = '';
  let lastNavOptions = null;
  const renderedSections = new WeakMap();

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>'"]/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char];
    });
  }

  function toast(message, kind) {
    const host = document.fullscreenElement || document.body;
    let box = document.getElementById('ciya-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'ciya-toast';
      box.className = 'toast-box';
    }
    if (box.parentElement !== host) host.appendChild(box);
    const item = document.createElement('div');
    item.className = 'toast-item ' + (kind || 'ok');
    item.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
    item.textContent = message;
    box.appendChild(item);
    setTimeout(function () { item.classList.add('leaving'); }, 3200);
    setTimeout(function () { item.remove(); }, 3700);
  }

  function redirectToLogin(scope) {
    const params = new URLSearchParams({ modo: 'acceso', next: scope });
    if (location.search) params.set('panelQuery', location.search);
    location.replace('index.html?' + params.toString());
    return false;
  }

  async function requireAccount(scope, title) {
    if (!Store.configured()) return showConfigRequired(title);
    if (Store.hasSession()) {
      try {
        await Store.authorize(PANELS[scope]?.requiredRole || scope);
        await Store.myRoles().catch(function () {});
        if (!Store.hasSession()) return redirectToLogin(scope);
        Store.onAccountChange(function () { redirectToLogin(scope); });
        initNav(lastNavActive || scope, lastNavOptions);
        return true;
      } catch {
        const info = await Store.myRoles().catch(function () { return null; });
        if (info && info.roles.length) {
          return showRoleRestricted(scope, title, info);
        }
        if (info) await Store.logout();
      }
    }
    return redirectToLogin(scope);
  }

  function showConfigRequired(title) {
    return new Promise(function (resolve) {
      const overlay = document.createElement('div');
      overlay.className = 'pin-overlay';
      overlay.innerHTML =
        '<div class="pin-card"><h2>Configuración requerida</h2>' +
        '<p class="muted">No se puede abrir <strong>' + escapeHtml(title) + '</strong> hasta completar la configuración de Supabase en <code>apps/web/shared/js/config.js</code>.</p>' +
        '<div class="row"><a class="btn primary" href="index.html">Ir al inicio</a>' +
        '<button class="btn ghost" type="button" data-cancel>Cerrar</button></div></div>';
      document.body.appendChild(overlay);
      overlay.querySelector('[data-cancel]').addEventListener('click', function () {
        overlay.remove();
        resolve(false);
      });
    });
  }

  function showRoleRestricted(scope, title, info) {
    return new Promise(function (resolve) {
      const overlay = document.createElement('div');
      overlay.className = 'pin-overlay';
      const allowedLinks = staffPanelsFor(info.roles).length > 1
        ? '<a class="btn primary" href="' + sessionMenuHref + '">' + sessionReturnLabel + '</a>'
        : staffPanelsFor(info.roles).map(function (id) {
          const panel = PANELS[id];
          return panel ? '<a class="btn primary" href="' + panel.href + '">Ir a ' + escapeHtml(panel.label) + '</a>' : '';
        }).join('');
      overlay.innerHTML =
        '<div class="pin-card"><h2>Acceso restringido por rol</h2>' +
        '<p class="muted">La sesión actual (<strong>' + escapeHtml(info.email || 'usuario') + '</strong>) no tiene permiso para <strong>' + escapeHtml(title) + '</strong>.</p>' +
        '<div class="row">' + allowedLinks + '</div>' +
        '<div class="row" style="margin-top:0.8rem"><button class="btn ghost" type="button" data-switch>Cambiar de cuenta</button>' +
        '<button class="btn ghost" type="button" data-cancel>Cerrar</button></div></div>';
      document.body.appendChild(overlay);
      overlay.querySelector('[data-switch]').addEventListener('click', async function () {
        overlay.remove();
        await Store.logout();
        resolve(redirectToLogin(scope));
      });
      overlay.querySelector('[data-cancel]').addEventListener('click', function () {
        overlay.remove();
        resolve(false);
      });
    });
  }

  async function logout() {
    await Store.logout();
    location.replace('portal.html');
  }

  // Confirmación dentro de la aplicación, en vez del diálogo nativo del
  // navegador. Devuelve true solo cuando el usuario pulsa Confirmar.
  function confirmDialog(options) {
    const config = options || {};
    return new Promise(function (resolve) {
      const overlay = document.createElement('div');
      overlay.className = 'pin-overlay';
      const id = 'ui-confirm-' + Math.random().toString(36).slice(2);
      overlay.innerHTML =
        '<div class="pin-card" role="dialog" aria-modal="true" aria-labelledby="' + id + '-title" aria-describedby="' + id + '-msg">' +
        '<h2 id="' + id + '-title">' + escapeHtml(config.title || 'Confirmar acción') + '</h2>' +
        '<p class="muted" id="' + id + '-msg">' + escapeHtml(config.message || '') + '</p>' +
        '<div class="row" style="margin-top:1rem;justify-content:flex-end">' +
        '<button class="btn ghost" type="button" data-cancel>' + escapeHtml(config.cancel || 'Cancelar') + '</button>' +
        '<button class="btn ' + (config.danger ? 'danger' : 'primary') + '" type="button" data-accept>' +
        escapeHtml(config.accept || 'Confirmar') + '</button></div></div>';
      document.body.appendChild(overlay);

      let settled = false;
      function close(value) {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeydown, true);
        overlay.remove();
        resolve(value);
      }
      function onKeydown(event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          close(false);
        }
      }
      document.addEventListener('keydown', onKeydown, true);
      const cancel = overlay.querySelector('[data-cancel]');
      const accept = overlay.querySelector('[data-accept]');
      cancel.addEventListener('click', function () { close(false); });
      accept.addEventListener('click', function () { close(true); });
      overlay.addEventListener('click', function (event) { if (event.target === overlay) close(false); });
      (config.danger ? cancel : accept).focus();
    });
  }

  let syncPaintTimer = null;

  async function submit(event, action, payload, privateCall, onSuccess, submitButton) {
    event.preventDefault();
    const target = event.currentTarget;
    const button = submitButton || event.submitter || (target && target.tagName === 'BUTTON'
      ? target
      : target && target.querySelector && target.querySelector('[type=submit]'));
    if (button) button.disabled = true;
    try {
      const result = await Store.action(action, payload, privateCall);
      if (onSuccess) onSuccess(result);
    } catch (error) {
      toast(error.message, 'bad');
    } finally {
      if (button) button.disabled = false;
    }
  }

  function renderWhenChanged(id, data, render) {
    const element = document.getElementById(id);
    if (!element) return;
    const key = JSON.stringify(data);
    if (renderedSections.get(element) === key) return;
    render(element);
    renderedSections.set(element, key);
  }

  function personLookupTemplate(prefix, {
    label = 'Cédula o nombre del estudiante',
    hint = 'Elige a un estudiante acreditado entre las coincidencias.',
    resultsLabel = 'Estudiantes encontrados',
    changeLabel = 'Cambiar estudiante',
    missing = ''
  } = {}) {
    return `
      <div id="${prefix}-lookup">
        <div class="field">
          <label for="${prefix}-search">${escapeHtml(label)}</label>
          <input id="${prefix}-search" type="search" maxlength="120" autocomplete="off"
            aria-controls="${prefix}-search-results"${hint ? ` aria-describedby="${prefix}-search-hint"` : ''}>
          ${hint ? `<p class="hint" id="${prefix}-search-hint">${escapeHtml(hint)}</p>` : ''}
        </div>
        <p class="hint student-search-status" id="${prefix}-search-status" role="status"></p>
        <ul class="student-search-results" id="${prefix}-search-results" aria-label="${escapeHtml(resultsLabel)}" hidden></ul>
        ${missing}
      </div>
      <div class="student-selected" id="${prefix}-selected" hidden>
        <div class="student-identity" id="${prefix}-identity"></div>
        <button class="btn ghost" id="${prefix}-change" type="button">${escapeHtml(changeLabel)}</button>
      </div>`;
  }

  function personSearchTerm(raw) {
    const term = raw.trim();
    return /^[0-9\s-]+$/.test(term) ? term.replace(/[\s-]/g, '') : term.replace(/\s+/g, ' ');
  }

  function bindPersonLookup(prefix, {
    searchPeople, renderIdentity, onSelect, onClear, onMissing, prefill = '',
    inputId = prefix + '-search',
    nameOnly = false, resetFormOnChange = true,
    searchError = 'No se pudo consultar la acreditación. Revisa la conexión y vuelve a intentar.'
  }) {
    const byId = function (id) { return document.getElementById(id); };
    const documentPattern = /^[0-9]{10}$/;
    const input = byId(inputId);
    const results = byId(prefix + '-search-results');
    const status = byId(prefix + '-search-status');
    const missing = byId(prefix + '-missing');
    const lookup = byId(prefix + '-lookup');
    const selected = byId(prefix + '-selected');
    const identity = byId(prefix + '-identity');
    const change = byId(prefix + '-change');
    let timer;
    let searchRequest = 0;

    function resetSearch() {
      clearTimeout(timer);
      ++searchRequest;
      results.replaceChildren();
      results.hidden = true;
      status.textContent = '';
      if (missing) missing.hidden = true;
    }

    function selectPerson(person, focus) {
      if (lookup) {
        identity.innerHTML = renderIdentity(person);
        lookup.hidden = true;
        selected.hidden = false;
      }
      onSelect(person, focus);
      resetSearch();
      return true;
    }

    function clearSelection() {
      resetSearch();
      input.value = '';
      if (lookup) {
        identity.replaceChildren();
        selected.hidden = true;
        lookup.hidden = false;
      }
      onClear?.();
    }

    async function search(term, request, selectExact) {
      try {
        const people = await searchPeople(term);
        if (request !== searchRequest || term !== personSearchTerm(input.value)) return;
        if (!people.length) {
          status.textContent = 'No se encontraron personas acreditadas.';
          if (missing) missing.hidden = false;
          if (documentPattern.test(term) && onMissing) onMissing();
          return false;
        }
        if (selectExact && people.length === 1 && people[0].cedula === term) {
          return selectPerson(people[0], false);
        }
        status.textContent = people.length === 1 ? '1 coincidencia.' : people.length + ' coincidencias.';
        if (people.length === 8) status.textContent = 'Mostrando hasta 8 coincidencias. Escribe más para precisar la búsqueda.';
        people.forEach(function (person) {
          const item = document.createElement('li');
          const button = document.createElement('button');
          button.className = 'student-identity';
          button.type = 'button';
          button.innerHTML = renderIdentity(person);
          button.onclick = function () { selectPerson(person, true); };
          item.append(button);
          results.append(item);
        });
        results.hidden = false;
      } catch {
        if (request !== searchRequest) return false;
        status.textContent = searchError;
      }
      return false;
    }

    function queueSearch(event) {
      resetSearch();
      const term = personSearchTerm(input.value);
      if (event.isComposing || !term) return;
      if (nameOnly && (/[0-9]/.test(term) || !/\p{L}/u.test(term))) return;
      if (term.length > 10 && /^[0-9]+$/.test(term)) {
        status.textContent = 'La cédula debe tener 10 dígitos.';
        return;
      }
      status.textContent = 'Buscando personas acreditadas…';
      const request = searchRequest;
      timer = setTimeout(function () { search(term, request, false); }, 250);
    }

    input.addEventListener('input', queueSearch);
    input.addEventListener('compositionend', queueSearch);
    input.addEventListener('keydown', function (event) {
      if (event.isComposing) return;
      if (event.key === 'Enter' && lookup) {
        event.preventDefault();
        if (results.hidden) queueSearch(event);
      }
      if (event.key === 'ArrowDown' && !results.hidden) {
        event.preventDefault();
        results.querySelector('button').focus();
      }
    });
    if (missing) missing.onclick = onMissing;
    if (change) {
      change.onclick = function () {
        if (resetFormOnChange) input.form.reset();
        clearSelection();
        input.focus();
      };
    } else {
      input.form.addEventListener('submit', resetSearch);
      input.form.addEventListener('reset', resetSearch);
    }
    function selectByDocument(documentNumber) {
      const term = personSearchTerm(documentNumber || '');
      if (!term) return Promise.resolve(false);
      clearTimeout(timer);
      ++searchRequest;
      input.value = term;
      status.textContent = 'Buscando persona acreditada…';
      return search(term, searchRequest, true);
    }

    input.value = prefill;
    if (prefill) {
      status.textContent = 'Buscando persona acreditada…';
      search(prefill, searchRequest, true);
    }
    return { input, change, clearSelection, selectByDocument };
  }

  function bindCounter(inputEl, counterEl, max) {
    function update() {
      const length = inputEl.value.length;
      counterEl.textContent = length + ' / ' + max;
      counterEl.classList.toggle('is-limit', length > max * 0.9);
    }

    inputEl.addEventListener('input', update);
    inputEl.form?.addEventListener('reset', function () { setTimeout(update, 0); });
    update();
    return update;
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

  function bindStudentDocument(input, hint) {
    bindFilteredText(input, function (raw) { return raw.replace(/\D/g, ''); }, 10);
    let checkedFormat = false;

    function update(event) {
      if (event?.isComposing) return;
      const digits = input.value;
      const valid = /^[0-9]{10}$/.test(digits);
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

  function bindIntegerInput(input) {
    input.addEventListener('beforeinput', function (event) {
      if (!event.isComposing && event.data && /\D/.test(event.data)) event.preventDefault();
    });
    input.addEventListener('paste', function (event) {
      if (/\D/.test(event.clipboardData?.getData('text/plain') || '')) event.preventDefault();
    });

    function clearInvalid(event) {
      if (!event.isComposing && (input.validity.badInput || /\D/.test(input.value))) input.value = '';
    }

    input.addEventListener('input', clearInvalid);
    input.addEventListener('compositionend', clearInvalid);
  }

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copiado al portapapeles');
    } catch (error) {
      const input = document.createElement('textarea');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      input.remove();
      toast('Copiado al portapapeles');
    }
  }

  function dateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    return date.toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Guayaquil' });
  }

  const navItems = {
    portal: ['portal.html', 'Portal', 'holiday_village'],
    cronograma: ['cronograma.html', 'Cronograma', 'schedule'],
    sesion: [sessionMenuHref, 'Sesión activa', 'dashboard']
  };
  staffPanels.forEach(function (id) {
    const panel = PANELS[id];
    navItems[id] = [panel.href, panel.label, panel.symbol];
  });

  function icon(name) {
    return '<span class="material-symbols-outlined" aria-hidden="true">' + escapeHtml(name) + '</span>';
  }

  function villancicoDetails(group) {
    const { fecha, fechaISO } = window.CIYA_DATA.evento;
    const ciclo = Store.cicloNombre(group.ciclo);
    return `
      <dl class="villancico-details">
        <div><dt>Fecha</dt><dd><time datetime="${escapeHtml(fechaISO)}">${escapeHtml(fecha)}</time></dd></div>
        <div><dt>Modalidad</dt><dd>${escapeHtml(group.categoria || 'Sin registrar')}</dd></div>
        <div><dt>Carrera</dt><dd>${escapeHtml(Store.carrera(group.carrera).nombre || 'Sin registrar')}</dd></div>
        <div><dt>Ciclo</dt><dd>${escapeHtml(ciclo || 'Sin registrar')}</dd></div>
      </dl>`;
  }

  function staffPanelsFor(roles) {
    return staffPanels.filter(function (id) {
      return roles.includes(PANELS[id].requiredRole || id) ||
        (roles.includes('recepcion') && (id === 'donaciones' || id === 'canje'));
    });
  }

  function buildNavLinks(roles, active, isLocal) {
    const staff = staffPanelsFor(roles);
    const publicLinks = ['portal', 'cronograma'];
    const isPublic = active === 'acceso' || active === 'qr' || publicLinks.includes(active);
    let items;
    if (isLocal) items = ['escenario'];
    else if (staff.length > 1 && staffPanels.includes(active)) {
      return '<a class="session-return" href="' + sessionMenuHref + '" data-nav="sesion">' +
        icon('arrow_forward_ios') + '<span>' + sessionReturnLabel + '</span></a>';
    } else if (staff.length > 1) items = [...publicLinks, 'sesion'];
    else if (staff.length) items = [...staff, 'cronograma'];
    else if (isPublic || roles.includes('asistente')) items = publicLinks;
    else items = ['cronograma'];

    return items.map(function (id) {
      const [href, label, symbol] = navItems[id];
      return '<a href="' + href + '" data-nav="' + id + '">' + icon(symbol) + '<span>' + label + '</span></a>';
    }).join('');
  }

  function renderRoleNav(active, options) {
    const isLocal = Boolean(options && options.local);
    const roles = isLocal ? ['escenario'] : (typeof Store.sessionRoles === 'function' ? Store.sessionRoles() : []);
    const hasStaffSession = !isLocal && Store.hasSession();
    const showOrganizationAccess = !isLocal && !hasStaffSession && Store.configured();
    const html = buildNavLinks(roles, active, isLocal);

    document.querySelectorAll('[data-role-links]').forEach(function (container) {
      container.innerHTML = html;
      container.hidden = isLocal;
    });
    document.querySelectorAll('[data-organization-access]').forEach(function (link) {
      link.hidden = !showOrganizationAccess;
    });
    document.querySelectorAll('[data-logout-btn]').forEach(function (btn) {
      btn.hidden = !hasStaffSession;
      if (!btn.dataset.logoutBound) {
        btn.dataset.logoutBound = '1';
        btn.addEventListener('click', logout);
      }
    });
  }

  function initNav(active, options) {
    lastNavActive = active || '';
    lastNavOptions = options || null;
    renderRoleNav(lastNavActive, options);
    const links = document.querySelectorAll('[data-nav]');
    links.forEach(function (link) {
      const isActive = link.dataset.nav === active;
      link.classList.toggle('active', isActive);
      if (isActive) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    const status = document.getElementById('sync-status');
    if (status && !status.hidden) {
      if (syncPaintTimer) {
        clearInterval(syncPaintTimer);
        syncPaintTimer = null;
      }
      if (options && options.local) {
        status.textContent = 'Escenario local';
        status.classList.remove('online');
        return;
      }
      const paint = function () {
        const remote = window.CIYA_STORE.isRemote();
        status.textContent = remote
          ? 'Sincronización activa'
          : Store.configured()
            ? 'Sin sincronización'
            : 'Configuración requerida';
        status.classList.toggle('online', remote);
      };
      paint();
      syncPaintTimer = setInterval(paint, 2000);
    }
  }

  function table(headers, rows, stacked = false) {
    if (!rows.length) return '<p class="empty">Sin registros todavía.</p>';
    const layout = stacked ? ' table-stack' : '';
    return '<div class="table-wrap' + layout + '"><table role="table"><thead role="rowgroup"><tr role="row">' + headers.map(function (h) {
      return '<th scope="col" role="columnheader">' + escapeHtml(h) + '</th>';
    }).join('') + '</tr></thead><tbody role="rowgroup">' + rows.map(function (row) {
      return '<tr role="row">' + row.map(function (cell, index) {
        const label = stacked ? '<span class="table-label" aria-hidden="true">' + escapeHtml(headers[index]) + '</span>' : '';
        return '<td role="cell">' + label + '<span>' + cell + '</span></td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }

  function csv(rows) {
    return '\ufeff' + rows.map(function (row) {
      return row.map(function (value) {
        let cell = String(value == null ? '' : value);
        if (/^\s*[=+@-]/.test(cell) || /^[\r\n\t]/.test(cell)) cell = "'" + cell;
        return '"' + cell.replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\n');
  }

  function donationReportRows(rows) {
    return [...rows].sort(function (a, b) {
      return a.nombre.localeCompare(b.nombre, 'es');
    }).map(function (row) {
      return { ...row, viveres: row.viveres ?? 0 };
    });
  }

  const donationCategories = [
    { key: 'juguetes', label: 'Juguetes' },
    { key: 'caramelos', label: 'Fundas de caramelos' },
    { key: 'viveres', label: 'Víveres' }
  ];

  function donationQuantities(row) {
    const counts = donationCategories.map(function (category) {
      return Math.max(0, Number(row[category.key]) || 0);
    });
    return { counts, total: counts.reduce(function (sum, count) { return sum + count; }, 0) };
  }

  function renderRanking(id, rows, renderAction) {
    const target = document.getElementById(id);
    if (!target) return;
    const report = donationReportRows(rows).map(function (row) {
      return { row, ...donationQuantities(row) };
    });
    const scale = Math.max(1, ...report.map(function (entry) { return entry.total; }));
    target.innerHTML = report.map(function ({ row, counts, total }) {
      const action = renderAction ? '<div class="ranking-actions">' + renderAction(row) + '</div>' : '';
      const segments = donationCategories.map(function ({ key }, index) {
        return '<span class="donation-color-' + key + '" style="width:' + (counts[index] / scale * 100) + '%"></span>';
      }).join('');
      const legend = donationCategories.map(function ({ key, label }, index) {
        return '<span><i class="donation-color-' + key + '" aria-hidden="true"></i>' +
          counts[index] + ' ' + label.toLowerCase() + '</span>';
      }).join('');
      return '<div class="ranking-row"><div class="ranking-head"><strong>' + escapeHtml(row.nombre) +
        '</strong>' + action + '</div><div class="donation-bar" aria-hidden="true">' + segments +
        '</div><small class="donation-legend">' + legend + '<span><strong>Total: ' + total + '</strong></span></small></div>';
    }).join('');
  }

  const topCourseColumns = ['Carrera', 'Ciclo', 'Paralelo', 'Juguetes', 'Fundas de caramelos', 'Víveres', 'Total'];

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
    const rows = topCourseRows(courses).map(function (row) { return row.map(escapeHtml); });
    element.innerHTML = (courses.length > 1 ? '<p>Empate en la cantidad total donada.</p>' : '') +
      table(topCourseColumns, rows, true);
  }

  function renderDonationReport(element, rows) {
    if (!rows.length) {
      element.innerHTML = '<p class="empty">Aún no hay totales disponibles.</p>';
      return;
    }

    const report = donationReportRows(rows).map(function (row) {
      return { nombre: row.nombre, counts: donationQuantities(row).counts };
    });
    const largest = Math.max(1, ...report.flatMap(({ counts }) => counts));
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, largest / 4)));
    const step = Math.ceil(largest / (4 * magnitude)) * magnitude;
    const axis = [4, 3, 2, 1, 0].map(function (tick) {
      return '<span>' + (tick * step) + '</span>';
    }).join('');
    const groups = report.map(function ({ nombre, counts }) {
      const columns = donationCategories.map(function ({ key, label }, index) {
        const count = counts[index];
        return '<div class="donation-chart-column" style="--column-height:' + (count / (4 * step) * 100) +
          '%" aria-label="' + label + ': ' + count + '" role="img">' +
          '<span aria-hidden="true">' + count + '</span><i aria-hidden="true" class="donation-color-' + key + '"></i></div>';
      }).join('');
      return '<section class="donation-chart-group" aria-label="' + escapeHtml(nombre) + '">' +
        '<div class="donation-chart-columns">' + columns + '</div>' +
        '<h3>' + escapeHtml(nombre) + '</h3></section>';
    }).join('');
    const legend = donationCategories.map(function ({ key, label }) {
      return '<span><i class="donation-color-' + key + '" aria-hidden="true"></i>' + label + '</span>';
    }).join('');
    element.innerHTML = '<div class="donation-chart-scroll" tabindex="0" role="region" aria-label="Gráfico de donaciones">' +
      '<div class="donation-chart"><div class="donation-chart-axis" aria-hidden="true">' + axis +
      '</div><div class="donation-chart-plot" style="--career-count:' + report.length + '">' + groups +
      '</div></div></div><div class="donation-legend donation-chart-legend">' + legend + '</div>';
  }

  function careerRecordsTemplate() {
    return `<dialog class="card career-records-dialog" id="career-records-dialog" aria-labelledby="career-records-title">
      <header class="career-records-header">
        <div class="row between">
          <h3 id="career-records-title"></h3>
          <form method="dialog"><button class="btn small" type="submit" autofocus>Cerrar</button></form>
        </div>
        <p class="career-records-total" id="career-records-total" hidden></p>
        <div class="row" id="career-records-switch" role="group" aria-label="Tipo de registro" hidden>
          <button class="btn small" type="button" data-career-view="attendees" aria-pressed="false" aria-controls="career-registered">Registrados</button>
          <button class="btn small" type="button" data-career-view="courses" aria-pressed="false" aria-controls="career-courses">Aportes por curso</button>
        </div>
      </header>
      <div class="career-records-content">
        <p class="hint" id="career-records-status" role="status"></p>
        <button class="btn small" id="career-records-retry" type="button" hidden>Reintentar</button>
        <section id="career-registered" data-career-panel="attendees" aria-label="Asistentes registrados" hidden></section>
        <section id="career-courses" data-career-panel="courses" aria-label="Aportes por curso" hidden></section>
      </div>
    </dialog>`;
  }

  function careerRecordsAction(career) {
    return '<button class="btn small" type="button" data-career-records="' + escapeHtml(career.id) +
      '" aria-haspopup="dialog" aria-controls="career-records-dialog" aria-label="Ver registros de ' +
      escapeHtml(career.nombre) + '">Ver registros</button>';
  }

  function bindCareerRecords(ranking, { load, includeDetails = false, focusFallback }) {
    const dialog = document.getElementById('career-records-dialog');
    const title = document.getElementById('career-records-title');
    const donationTotal = document.getElementById('career-records-total');
    const status = document.getElementById('career-records-status');
    const retry = document.getElementById('career-records-retry');
    const controls = document.getElementById('career-records-switch');
    const views = Array.from(controls.querySelectorAll('[data-career-view]'));
    const panels = Array.from(dialog.querySelectorAll('[data-career-panel]'));
    const attendeeHeaders = includeDetails ? ['Estudiante', 'Cédula', 'Ciclo', 'Acreditación'] : ['Estudiante'];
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
      controls.hidden = retry.hidden = donationTotal.hidden = true;
      showView(null);
      status.textContent = 'Consultando registros…';
      try {
        const { attendees, courses = [], donors = [] } = await load(selection.id);
        if (active !== selection || !dialog.open) return;
        document.getElementById('career-registered').innerHTML = attendees.length ?
          table(attendeeHeaders, attendees.map(function (person) {
            const details = includeDetails ? [person.cedula, Store.cicloNombre(person.ciclo) || '—', dateTime(person.checked_in_at)] : [];
            return [person.nombre, ...details].map(escapeHtml);
          }), includeDetails) : '<p class="empty">Aún no hay asistentes registrados en esta carrera.</p>';
        const courseRows = courses.map(function (course) {
          const { counts, total } = donationQuantities(course);
          return [Store.cicloNombre(course.ciclo), course.paralelo, ...counts, total];
        });
        document.getElementById('career-courses').innerHTML = courseRows.length ?
          table(['Ciclo', 'Paralelo', 'Juguetes', 'Fundas de caramelos', 'Víveres', 'Total'],
            courseRows.map(function (row) { return row.map(escapeHtml); }), true) :
          '<p class="empty">Aún no hay aportes por curso para esta carrera.</p>';
        const courseTotal = courseRows.reduce(function (sum, row) { return sum + row.at(-1); }, 0);
        const earlierTotal = donors.reduce(function (sum, donor) { return sum + donationQuantities(donor).total; }, 0);
        donationTotal.textContent = 'Total de donaciones: ' + (courseTotal + earlierTotal);
        donationTotal.hidden = false;
        for (const button of views) {
          const isAttendees = button.dataset.careerView === 'attendees';
          const count = isAttendees ? attendees.length : courses.length;
          button.textContent = (isAttendees ? 'Registrados' : 'Aportes por curso') + ' (' + count + ')';
        }
        status.textContent = '';
        controls.hidden = false;
        showView('attendees');
      } catch {
        if (active !== selection || !dialog.open) return;
        status.textContent = 'No se pudieron consultar los registros de esta carrera.';
        retry.hidden = false;
      }
    }

    function findCareerButton(id) {
      return Array.from(ranking.querySelectorAll('[data-career-records]')).find(function (button) {
        return button.dataset.careerRecords === id;
      });
    }

    function openRecords(id, button = findCareerButton(id)) {
      active = { id, button };
      title.textContent = Store.carrera(id).nombre;
      dialog.showModal();
      loadRecords(active);
    }

    ranking.addEventListener('click', function (event) {
      const button = event.target.closest('[data-career-records]');
      if (button) openRecords(button.dataset.careerRecords, button);
    });
    for (const button of views) {
      button.addEventListener('click', function () { showView(button.dataset.careerView); });
    }
    retry.addEventListener('click', function () { if (active) loadRecords(active); });
    dialog.addEventListener('close', function () {
      if (!active || dialog.open) return;
      const trigger = active.button?.isConnected ? active.button : findCareerButton(active.id);
      (trigger || focusFallback)?.focus();
      active = null;
    });

    return openRecords;
  }

  window.CIYA_UI = {
    renderWhenChanged,
    bindCounter,
    personLookupTemplate,
    bindPersonLookup,
    personSearchTerm,
    bindFilteredText,
    bindStudentDocument,
    bindIntegerInput,
    panels: PANELS,
    staffPanelsFor,
    icon: icon,
    escapeHtml: escapeHtml,
    toast: toast,
    requireAccount: requireAccount,
    confirm: confirmDialog,
    submit: submit,
    logout: logout,
    download: download,
    copy: copy,
    dateTime: dateTime,
    villancicoDetails: villancicoDetails,
    initNav: initNav,
    csv: csv,
    renderRanking: renderRanking,
    donationReportRows,
    renderDonationReport,
    renderTopDonationCourses,
    topCourseColumns,
    topCourseRows,
    careerRecordsTemplate,
    careerRecordsAction,
    bindCareerRecords,
    table: table
  };
})();
