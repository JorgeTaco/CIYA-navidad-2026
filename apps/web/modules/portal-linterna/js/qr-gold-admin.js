(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const QRCode = window.CIYA_QR_CODE;
  const esc = UI.escapeHtml;
  const goldTestResetUi = window.CIYA_CONFIG.goldTestResetUi === true;

  function template() {
    return `
      <section class="section card" id="dorados" aria-labelledby="gold-print-title">
        <h2 id="gold-print-title" tabindex="-1">Impresión privada de los QR Dorados</h2>
        <p>Imprime los tres QR oficiales, uno por hoja A4, para colocarlos en la facultad. El primer escaneo reserva el código de canje.</p>
        <div class="row">
          <button class="btn" id="print-gold" type="button" disabled>Imprimir QR Dorados</button>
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
        <p class="hint" id="gold-print-status" role="status">Cargando los QR Dorados…</p>
        <div class="grid auto gold-print-grid" id="gold-links"></div>
      </section>`;
  }

  async function setup() {
    const button = document.getElementById('print-gold');
    const status = document.getElementById('gold-print-status');
    const links = document.getElementById('gold-links');

    button.addEventListener('click', function () {
      document.body.classList.add('print-gold');
      window.addEventListener('afterprint', function () {
        document.body.classList.remove('print-gold');
      }, { once: true });
      window.print();
    });

    let sealed = false;
    try {
      const data = await Store.qrGoldPrintData();
      if (!links.isConnected) return;
      sealed = data.sealed;
      button.disabled = !renderCodes(links, data.goldLinks);
      status.textContent = button.disabled ? 'Los tres QR Dorados no están disponibles para imprimir.' : '';
    } catch (error) {
      status.textContent = 'No se pudieron cargar los QR Dorados. ' + error.message;
    }
    if (goldTestResetUi && links.isConnected) setupGoldTestReset(sealed);
  }

  function renderCodes(container, links) {
    container.innerHTML = links.map(function (gold) {
      const url = new URL('qr.html#dorado=' + gold.secret, location.href).href;
      const title = 'QR Dorado ' + gold.slot;
      let qr = '<p class="muted">No se pudo generar este QR.</p>';
      try {
        qr = QRCode.toSvg(url, { label: 'Código oficial del ' + title, margin: 4 });
      } catch {}
      return `<article class="card gold-print-card qr-sheet">
        <h3>${esc(title)}</h3>
        ${qr}
      </article>`;
    }).join('');
    return container.querySelectorAll('.qr-svg').length === 3;
  }

  function restoreDialogFocus(trigger, headingId) {
    const available = trigger?.isConnected && !trigger.disabled && trigger.getClientRects().length;
    (available ? trigger : document.getElementById(headingId)).focus();
  }

  async function setupGoldTestReset(sealed) {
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
        status.textContent = capability.sealed ?? sealed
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
      if (!dialog.open) restoreDialogFocus(button, 'gold-print-title');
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

  window.CIYA_QR_GOLD_ADMIN = { template, setup };
})();
