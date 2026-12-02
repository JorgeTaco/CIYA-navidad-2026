(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const esc = UI.escapeHtml;
  const byId = function (id) { return document.getElementById(id); };

  function template() {
    return `
      <section class="access-banner" aria-labelledby="access-title">
        <div class="access-lights" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
        </div>
        <div class="access-banner-copy">
          <h1 id="access-title">Ingenio que ilumina <em>la Navidad</em></h1>
          <p>CIYA Navidad 2026</p>
        </div>
        <div class="tree-art access-art">
          <div class="tree-art-content">
            <img src="modules/portal-linterna/media/arbol-navidad.webp" width="1024" height="1024" alt="Árbol de Navidad verde con luces y una estrella doradas">
          </div>
          <div class="tree-sparkles" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
        </div>
        <p class="access-motto">5 carreras, 1 energía solidaria</p>
      </section>

      <div class="access-choices" id="acceso-grid">
        <section class="card access-signin" id="acceso-login" aria-labelledby="access-staff" tabindex="-1">
          <div class="access-card-heading">
            <span class="feature-icon">${UI.icon('admin_panel_settings')}</span>
            <div>
              <h2 id="access-staff">Acceso de organización</h2>
              <p>Recepción, Escenario, Administración y Deseos 2027</p>
            </div>
          </div>
          <form id="form-acceso">
            <div class="field">
              <label for="acceso-email">Correo de organización</label>
              <input id="acceso-email" type="email" autocomplete="username" required placeholder="usuario@organizacion.ec">
            </div>
            <div class="field">
              <label for="acceso-password">Contraseña</label>
              <input id="acceso-password" type="password" autocomplete="current-password" required>
            </div>
            <p class="pin-error" id="acceso-error" role="alert" hidden></p>
            <button class="btn primary wide access-submit" type="submit"><span id="acceso-submit-label">Iniciar sesión</span>${UI.icon('arrow_forward_ios')}</button>
          </form>
        </section>

        <section class="card access-signin" id="acceso-config" hidden>
          <div class="access-card-heading">
            <span class="feature-icon">${UI.icon('admin_panel_settings')}</span>
            <div>
              <h2>Acceso de organización</h2>
              <p>Configuración pendiente de Supabase</p>
            </div>
          </div>
        </section>

        <a class="btn ghost access-back" href="portal.html">Volver al portal</a>
      </div>

      <section class="card access-signin access-signed-in" id="acceso-panels" aria-labelledby="access-session" hidden>
        <div class="access-card-heading">
          <span class="feature-icon">${UI.icon('admin_panel_settings')}</span>
          <div>
            <h2 id="access-session" tabindex="-1">Sesión activa</h2>
            <p id="acceso-user"></p>
          </div>
        </div>
        <h3 id="access-modules-title">Elige un módulo</h3>
        <nav class="grid access-module-menu" id="acceso-role-cards" aria-labelledby="access-modules-title"></nav>
      </section>`;
  }

  function mount() {
    byId('acceso-root').innerHTML = template();
  }

  function destinationFor(roles) {
    const modules = UI.staffPanelsFor(roles);
    const params = new URLSearchParams(location.search);
    const requested = params.get('next');
    if (modules.includes(requested)) {
      const [href, defaultQuery] = UI.panels[requested].href.split('?');
      const query = new URLSearchParams(params.get('panelQuery') || '');
      for (const [key, value] of new URLSearchParams(defaultQuery)) query.set(key, value);
      return href + (query.size ? '?' + query : '');
    }
    if (modules.length === 1) {
      return UI.panels[modules[0]].href;
    }
    return null;
  }

  function showAuthorized(info) {
    Store.onAccountChange(function () { location.replace('portal.html'); });
    UI.initNav('acceso');
    byId('acceso-config').hidden = true;
    byId('acceso-grid').hidden = true;
    byId('acceso-panels').hidden = false;
    byId('acceso-user').textContent = info.email;
    byId('acceso-user').hidden = !info.email;
    byId('acceso-role-cards').innerHTML = UI.staffPanelsFor(info.roles).map(function (id) {
      const panel = UI.panels[id];
      return '<a class="card-link access-panel-link" href="' + panel.href + '">' +
        '<span class="feature-icon">' + UI.icon(panel.symbol) + '</span>' +
        '<div><h3>' + esc(panel.label) + '</h3><p>' + esc(panel.description) + '</p></div>' +
        UI.icon('arrow_forward_ios') + '</a>';
    }).join('');
    byId('access-session').focus({ preventScroll: location.hash !== '#acceso-panels' });
  }

  function showLogin() {
    UI.initNav('acceso');
    byId('acceso-config').hidden = true;
    byId('acceso-panels').hidden = true;
    byId('acceso-grid').hidden = false;
    if (location.hash === '#acceso-login') byId('acceso-login').focus();
  }

  async function submitCredentials(email, password) {
    const button = byId('form-acceso').querySelector('[type=submit]');
    const errorBox = byId('acceso-error');
    const label = byId('acceso-submit-label');
    errorBox.hidden = true;
    button.disabled = true;
    label.textContent = 'Iniciando sesión…';
    try {
      const info = await Store.loginAccount(email, password);
      const target = destinationFor(info.roles);
      if (target) {
        location.replace(target);
        return;
      }
      showAuthorized(info);
    } catch (error) {
      errorBox.textContent = error.message;
      errorBox.hidden = false;
      button.disabled = false;
      label.textContent = 'Iniciar sesión';
    }
  }

  async function init() {
    const mode = new URLSearchParams(location.search).get('modo');
    const accessAnchor = location.hash === '#acceso-login' || location.hash === '#acceso-panels';
    const isOrganizationAccess = mode === 'acceso' || (mode === null && accessAnchor);
    if (!isOrganizationAccess) {
      location.replace('portal.html' + location.search + location.hash);
      return;
    }

    mount();
    UI.initNav('acceso');

    if (!Store.configured()) {
      byId('acceso-login').hidden = true;
      byId('acceso-config').hidden = false;
      return;
    }

    byId('form-acceso').addEventListener('submit', function (event) {
      event.preventDefault();
      submitCredentials(byId('acceso-email').value.trim(), byId('acceso-password').value);
    });

    if (Store.hasSession()) {
      try {
        const info = await Store.myRoles();
        if (info.roles.length) {
          const target = destinationFor(info.roles);
          if (target) {
            location.replace(target);
            return;
          }
          showAuthorized(info);
          return;
        }
        await Store.logout();
      } catch (error) {
        if (Store.hasSession()) {
          byId('acceso-error').textContent = error.message;
          byId('acceso-error').hidden = false;
        }
      }
    }

    showLogin();
  }

  window.CIYA_ACCESO = { mount, init };
  init();
})();
