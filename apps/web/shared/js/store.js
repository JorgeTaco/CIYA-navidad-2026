(function () {
  'use strict';

  const config = window.CIYA_CONFIG;
  const sessionKey = 'ciya2026:session:v2';
  const rolesKey = 'ciya2026:roles:v1';
  const staffStorageKey = 'ciya2026:staff-storage:v1';
  const staffPanels = ['recepcion', 'donaciones', 'canje', 'escenario', 'admin', 'deseos'];
  const endedSessionCodes = new Set(['invalid_grant', 'refresh_token_not_found', 'refresh_token_already_used',
    'session_not_found', 'session_expired', 'user_not_found', 'user_banned']);
  const empty = { attendees: [], donations: [], groups: [], deseos: [], scores: [], puertas: [],
    qrClaims: [], ranking: [], counts: {}, receipts: {}, recepcionCerrada: false, sealed: false, sealedAt: null, snapshot: null };
  const listeners = new Set();
  const accountListeners = new Set();
  const goldScanTokens = new Map();
  let state = { ...empty };
  let scope = 'public';
  let online = false;
  let refreshPromise;
  let readPromise;
  let syncTimer = null;
  let visibilityBound = false;
  let pending = new Map();
  const tabStorage = getStorage('sessionStorage') || temporaryStorage();
  const staffStorage = getStorage('localStorage') || tabStorage;
  restorePreviousSession();

  function configured() {
    return Boolean(config.supabaseUrl && config.supabaseAnonKey);
  }

  function requireConfig() {
    if (!configured()) throw new Error('Falta la configuración de Supabase en apps/web/shared/js/config.js.');
  }

  function readStorage(storage, key) {
    try { return JSON.parse(storage.getItem(key)); }
    catch { return null; }
  }

  function getStorage(type) {
    try {
      const storage = window[type];
      const probe = sessionKey + ':probe';
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      return storage;
    } catch { return null; }
  }

  function temporaryStorage() {
    const values = new Map();
    return {
      getItem: function (key) { return values.get(key) ?? null; },
      setItem: function (key, value) { values.set(key, value); },
      removeItem: function (key) { values.delete(key); }
    };
  }

  function restorePreviousSession() {
    if (staffStorage === tabStorage) return;
    const previous = readStorage(tabStorage, sessionKey);
    const info = readStorage(tabStorage, rolesKey);
    if (previous && !session() && !staffStorage.getItem(staffStorageKey)) {
      saveSession(previous);
      if (info?.mode === 'staff') staffStorage.setItem(rolesKey, JSON.stringify(info));
    }
    tabStorage.removeItem(sessionKey);
    if (info?.mode === 'staff') tabStorage.removeItem(rolesKey);
  }

  function session() {
    return readStorage(staffStorage, sessionKey);
  }

  function saveSession(credentials) {
    if (staffStorage !== tabStorage) staffStorage.setItem(staffStorageKey, '1');
    staffStorage.setItem(sessionKey, JSON.stringify(credentials));
  }

  function clearSession() {
    if (staffStorage !== tabStorage) staffStorage.setItem(staffStorageKey, '1');
    staffStorage.removeItem(sessionKey);
    staffStorage.removeItem(rolesKey);
    tabStorage.removeItem(sessionKey);
    tabStorage.removeItem(rolesKey);
  }

  function cachedRoles() {
    if (session()) {
      const info = readStorage(staffStorage, rolesKey);
      return { email: info?.email || '', roles: staffRoles(info?.roles), mode: 'staff' };
    }
    const visitor = readStorage(tabStorage, rolesKey);
    if (visitor?.mode === 'asistente') return { email: visitor.email || '', roles: ['asistente'], mode: 'asistente' };
    return { email: '', roles: [], mode: '' };
  }

  function staffRoles(roles) {
    return Array.isArray(roles) ? roles.filter(function (role) { return staffPanels.includes(role); }) : [];
  }

  function notifyAccountChange() {
    accountListeners.forEach(function (listener) { listener(); });
  }

  if (staffStorage !== tabStorage) {
    window.addEventListener('storage', function (event) {
      if (event.storageArea !== staffStorage) return;
      if (event.key === null || (event.key === sessionKey && !event.newValue)) notifyAccountChange();
      if (event.key === sessionKey && event.oldValue && event.newValue) {
        try {
          if (JSON.parse(event.oldValue)?.user?.id !== JSON.parse(event.newValue)?.user?.id) notifyAccountChange();
        } catch { notifyAccountChange(); }
      }
    });
  }

  async function hashKey(text) {
    if (globalThis.crypto && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(digest)).join('.');
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch >>> 8), 0x811c9dc5) >>> 0;
    }
    return h1.toString(16) + '.' + h2.toString(16);
  }

  async function request(path, body, token) {
    requireConfig();
    const bearer = token || (config.supabaseAnonKey.startsWith('eyJ') ? config.supabaseAnonKey : '');
    let response;
    try {
      response = await fetch(config.supabaseUrl.replace(/\/$/, '') + path, {
        method: 'POST',
        headers: { apikey: config.supabaseAnonKey,
          ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000)
      });
    } catch {
      throw new Error('Sin conexión con el servidor. Puedes reintentar la misma operación.');
    }
    const result = await response.json().catch(function () { throw new Error('El servidor devolvió una respuesta inesperada.'); });
    if (!response.ok) {
      const error = new Error(result.message || result.msg || result.error_description || 'La operación no se pudo completar.');
      error.code = result.code || result.error_code || result.error;
      throw error;
    }
    return result;
  }

  function validToken(current) {
    return current && Date.now() < current.expires_at * 1000 - 60000;
  }

  async function refreshSession() {
    const current = session();
    if (!current) throw new Error('Inicia sesión con tu cuenta de organización.');
    if (validToken(current)) return current.access_token;
    try {
      const fresh = await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: current.refresh_token });
      if (session()?.access_token !== current.access_token) throw new Error('La sesión cambió. Vuelve a intentar.');
      saveSession(fresh);
      return fresh.access_token;
    } catch (error) {
      if (endedSessionCodes.has(error.code) && session()?.access_token === current.access_token) {
        clearSession();
        notifyAccountChange();
      }
      throw error;
    }
  }

  async function tokenFor() {
    const current = session();
    if (!current) throw new Error('Inicia sesión con tu cuenta de organización.');
    if (validToken(current)) return current.access_token;
    if (!refreshPromise) {
      const locks = window.navigator?.locks;
      refreshPromise = (locks && staffStorage !== tabStorage
        ? locks.request(sessionKey, function () {
          if (session()?.user?.id !== current.user?.id) throw new Error('La sesión cambió. Vuelve a intentar.');
          return refreshSession();
        })
        : refreshSession()).finally(function () { refreshPromise = null; });
    }
    return refreshPromise;
  }

  async function rpc(name, args, privateCall) {
    return request('/rest/v1/rpc/' + name, args, privateCall ? await tokenFor() : null);
  }

  async function load() {
    requireConfig();
    if (readPromise) return readPromise;
    readPromise = rpc('ciya_read', { panel: scope }, scope !== 'public').then(function (value) {
      const next = { ...empty, ...value };
      const changed = !online || JSON.stringify(next) !== JSON.stringify(state);
      state = next;
      online = true;
      if (changed) listeners.forEach(function (listener) { listener(state); });
    }).catch(function () {
      if (!online) return;
      online = false;
      listeners.forEach(function (listener) { listener(state); });
    }).finally(function () { readPromise = null; });
    return readPromise;
  }

  function uuid() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, function (value) { return value.toString(16).padStart(2, '0'); }).join('');
    return hex.replace(/^(........)(....)(....)(....)/, '$1-$2-$3-$4-');
  }

  function goldScanToken(secret) {
    const key = 'ciya2026:gold-scan:' + secret.toLowerCase();
    if (goldScanTokens.has(key)) return goldScanTokens.get(key);
    let token;
    try { token = localStorage.getItem(key); } catch {}
    if (!token) {
      token = uuid();
      try { localStorage.setItem(key, token); } catch {}
    }
    goldScanTokens.set(key, token);
    return token;
  }

  async function accountRoles(token, email) {
    try {
      const info = await request('/rest/v1/rpc/ciya_my_roles', {}, token);
      return { email: info?.email || email, roles: staffRoles(info?.roles) };
    } catch (error) {
      const checks = await Promise.allSettled(staffPanels.map(function (panel) {
        return request('/rest/v1/rpc/ciya_access', { panel }, token).then(function () { return panel; });
      }));
      const roles = checks.filter(function (item) { return item.status === 'fulfilled'; })
        .map(function (item) { return item.value; });
      if (!roles.length && checks.some(function (item) {
        return item.status === 'rejected' && !/no tiene acceso/i.test(item.reason?.message || '');
      })) throw error;
      return { email, roles };
    }
  }

  window.CIYA_STORE = {
    configured,
    hasSession: function () { return configured() && Boolean(session()); },
    hasAccessSession: function () { return configured() && Boolean(session() || cachedRoles().roles.length); },
    sessionRoles: function () { return configured() ? cachedRoles().roles : []; },
    sessionInfo: function () { return configured() ? cachedRoles() : { email: '', roles: [], mode: '' }; },
    onAccountChange: function (listener) { accountListeners.add(listener); },
    enterAsistente: function () {
      requireConfig();
      if (session()) clearSession();
      tabStorage.setItem(rolesKey, JSON.stringify({ email: 'Estudiante / Docente', roles: ['asistente'], mode: 'asistente' }));
    },
    async myRoles() {
      const token = await tokenFor();
      const current = session();
      const info = await accountRoles(token, current?.user?.email || '');
      const active = session();
      if (!active || (active.access_token !== token && active.user?.id !== current?.user?.id)) {
        throw new Error('La sesión cambió. Vuelve a intentar.');
      }
      staffStorage.setItem(rolesKey, JSON.stringify({ ...info, mode: 'staff' }));
      return info;
    },
    async loginAccount(email, password) {
      requireConfig();
      const credentials = await request('/auth/v1/token?grant_type=password', { email, password });
      try {
        const info = await accountRoles(credentials.access_token, credentials.user?.email || email);
        if (!info.roles.length) {
          throw new Error('Esta cuenta no tiene un rol de organización asignado.');
        }
        tabStorage.removeItem(rolesKey);
        saveSession(credentials);
        staffStorage.setItem(rolesKey, JSON.stringify({ ...info, mode: 'staff' }));
        return info;
      } catch (error) {
        if (session()?.access_token === credentials.access_token) clearSession();
        await request('/auth/v1/logout?scope=local', {}, credentials.access_token).catch(function () {});
        throw error;
      }
    },
    async authorize(panel) {
      requireConfig();
      return rpc('ciya_access', { panel }, true);
    },
    async logout() {
      const current = session();
      clearSession();
      if (current && configured()) {
        await request('/auth/v1/logout?scope=local', {}, current.access_token).catch(function () {});
      }
    },
    async init(panel) {
      scope = panel || 'public';
      if (scope === 'offline') return;
      requireConfig();
      await load();
      if (!syncTimer) syncTimer = setInterval(function () { if (!document.hidden) load(); }, config.syncIntervalMs);
      if (!visibilityBound) {
        visibilityBound = true;
        document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
      }
    },
    get: function () { return state; },
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return function () { listeners.delete(listener); };
    },
    isRemote: function () { return online; },
    async action(action, payload, privateCall) {
      requireConfig();
      const key = JSON.stringify([action, payload]);
      if (pending.has(key)) return pending.get(key).promise;
      const fingerprint = await hashKey(key);
      if (pending.has(key)) return pending.get(key).promise;
      const storageKey = 'ciya:retry:' + action + ':' + fingerprint;
      const entry = { id: tabStorage.getItem(storageKey) || uuid() };
      tabStorage.setItem(storageKey, entry.id);
      const args = { payload, request_id: entry.id };
      let write;
      if (action === 'public_checkin') write = rpc('ciya_public_checkin', args, false);
      else if (action === 'seal_reception') write = rpc('ciya_seal_reception', { request_id: entry.id }, true);
      else if (action === 'redeem') write = rpc('ciya_redeem_gold', args, true);
      else if (action === 'wall_submit') write = rpc('ciya_wall_submit', args, privateCall);
      else if (action === 'wall_review') write = rpc('ciya_wall_review', args, true);
      else write = rpc('ciya_write', { action, ...args }, privateCall);
      entry.promise = write
        .then(async function (result) {
          tabStorage.removeItem(storageKey);
          if (readPromise) await readPromise;
          await load();
          if (result.revoked === true) {
            throw new Error('Este canje fue reiniciado. Escanea de nuevo el QR Dorado antes de canjearlo.');
          }
          return result;
        }).finally(function () { pending.delete(key); });
      pending.set(key, entry);
      return entry.promise;
    },
    async reopenReception(sealedAt) {
      try {
        return await rpc('ciya_reopen_reception', { expected_sealed_at: sealedAt }, true);
      } finally {
        if (readPromise) await readPromise;
        await load();
      }
    },
    officialDraw(command, revision, prize) {
      return rpc('ciya_official_draw', { command, expected_revision: revision, prize: prize ?? null }, true);
    },
    newRequestId: uuid,
    searchAccreditedStudents: function (term) {
      return rpc('ciya_reception_search', { term }, true);
    },
    receptionWall: function (cedula) {
      return rpc('ciya_reception_wall', { document_number: cedula }, true);
    },
    receptionWallExport: function () {
      return rpc('ciya_reception_wall_export', {}, true);
    },
    receptionCareerRecords: function (id) {
      return rpc('ciya_reception_career_records', { career_id: id }, true);
    },
    publicCareerRecords: function (id) {
      return rpc('ciya_public_career_records', { career_id: id }, false);
    },
    qrRoute: function () {
      return rpc('ciya_qr_route', {}, true);
    },
    async qrGoldPrintData() {
      const data = await rpc('ciya_read', { panel: 'admin' }, true);
      return { goldLinks: data.goldLinks || [], sealed: data.sealed === true };
    },
    qrActivity: function (id) {
      return rpc('ciya_qr_activity', { activity_id: id }, false);
    },
    gold: function (secret) {
      return rpc('ciya_gold', { secret, scan_token: goldScanToken(secret) }, false);
    },
    goldTestReset: function (applyReset) {
      return rpc('ciya_gold_test_reset', { apply_reset: applyReset }, true);
    },
    goldTestResetSlot: function (slot = null, revision = null) {
      return rpc('ciya_gold_test_reset_slot', { target_slot: slot, expected_revision: revision }, true);
    },
    searchWishAuthors: function (term) {
      return rpc('ciya_wish_authors', { term }, false);
    },
    searchWallPeople: function (term) {
      return rpc('ciya_wall_people', { term }, false);
    },
    ranking: function () {
      return state.ranking.length ? state.ranking : window.CIYA_DATA.carreras.map(function (carrera) {
        return { ...carrera, puntos: 0, juguetes: 0, caramelos: 0, total: 0, donantes: 0, puesto: 1 };
      });
    },
    carrera: function (id) {
      return window.CIYA_DATA.carreras.find(function (carrera) { return carrera.id === id; }) ||
        { id, nombre: id, color: '#ffffff', sigla: '?' };
    },
    cicloNombre: function (id) {
      return window.CIYA_DATA.ciclos.find(function (item) { return item.id === id; })?.nombre;
    }
  };

})();
