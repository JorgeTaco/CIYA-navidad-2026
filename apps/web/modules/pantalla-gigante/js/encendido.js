(function () {
  'use strict';

  const UI = window.CIYA_UI;
  const Data = window.CIYA_DATA;
  const Store = window.CIYA_STORE;
  const Sound = window.CIYA_SOUND;
  const CFG = window.CIYA_CONFIG;
  const esc = UI.escapeHtml;
  const ignicion = { count: 10, running: false, timer: null, step: -1, cue: null };
  const serial = { port: null, reader: null, armed: false, connecting: false };
  const tokens = new Set((CFG?.serialTriggerTokens || ['SENSOR', 'TRIGGER', 'DISPARO', 'IGNITE', '1'])
    .map(function (token) { return String(token).toUpperCase(); }));

  function template() {
    return `
      <h2>Encendido 5 en 1</h2>
      <p class="muted">Inicia una cuenta regresiva de 10 segundos para proyectar la secuencia de las cinco carreras.</p>
      <p class="hint">El sensor Arduino/ESP32 dispara la cuenta por puerto serial cuando el disparo está armado.</p>
      <div class="row">
        <button class="btn small" id="serial-connect" type="button">Conectar sensor serial</button>
        <button class="btn small" id="serial-arm" type="button" disabled>Armar disparo del sensor</button>
        <span class="badge" id="serial-status">Sin conectar</span>
      </div>
      <p class="hint">Al armar se proyecta en pantalla completa. Si no hay placa, usa el botón manual o la barra espaciadora.</p>
      <button class="btn primary wide" id="ignicion-manual" type="button" style="margin-top:0.6rem">Iniciar cuenta regresiva</button>
      <p class="hint">También puedes iniciarla con la barra espaciadora cuando esta pestaña está activa.</p>
      <div id="secuencia-encendido"></div>`;
  }

  function mount() {
    const root = document.getElementById('encendido-root');
    if (root) root.innerHTML = template();
  }

  function status() {
    return { count: ignicion.count, running: ignicion.running, step: ignicion.step };
  }

  function serialStatus() {
    return { connected: Boolean(serial.port), armed: serial.armed, connecting: serial.connecting };
  }

  async function projectFullscreen() {
    const stage = document.getElementById('stage-screen');
    if (!stage || !stage.requestFullscreen || document.fullscreenElement) return;
    try {
      await stage.requestFullscreen();
    } catch {
      UI.toast('Usa el botón de pantalla completa de la consola.', 'warn');
    }
  }

  function renderSequence() {
    const container = document.getElementById('secuencia-encendido');
    if (!container) return;
    document.getElementById('ignicion-manual').disabled = ignicion.running ||
      (ignicion.step >= 0 && ignicion.step < Data.secuenciaEncendido.length);
    container.innerHTML = Data.secuenciaEncendido.map(function (id, index) {
      const carrera = Store.carrera(id);
      const state = index === ignicion.step ? 'active' : index < ignicion.step ? 'done' : '';
      return '<div class="timeline-step ' + state + '" style="--step-color:' + carrera.color + '">' +
        '<span class="step-index">' + (index + 1) + '</span><span>' + esc(carrera.nombre) + '</span></div>';
    }).join('');
  }

  function render() {
    renderSequence();
    window.CIYA_STAGE_RENDER?.();
  }

  function startIgnicion() {
    if (ignicion.running) return;
    // El audio de la cuenta se agenda aquí como un único cue; el intervalo
    // siguiente solo gobierna lo que se proyecta, incluidas las carreras.
    ignicion.cue?.stop?.();
    ignicion.cue = Sound.encendido();
    ignicion.running = true;
    ignicion.count = 10;
    ignicion.step = -1;
    const deadline = performance.now() + 10000;
    render();
    ignicion.timer = setInterval(function () {
      const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      if (seconds === ignicion.count) return;
      ignicion.count = seconds;
      if (seconds === 0) {
        clearInterval(ignicion.timer);
        ignicion.timer = null;
        ignicion.running = false;
        ignicion.step = Data.secuenciaEncendido.length;
        render();
      } else if (seconds <= 5) {
        // Con 5 en el cronómetro se enciende la primera carrera; cada segundo
        // siguiente enciende la siguiente, hasta la quinta con el 1.
        ignicion.step = 5 - seconds;
        render();
      } else {
        window.CIYA_STAGE_RENDER?.();
      }
    }, 50);
  }

  async function connectSerial() {
    if (serial.connecting) return;
    if (!navigator.serial) return UI.toast('Web Serial requiere Chrome o Edge de escritorio.', 'bad');
    serial.connecting = true;
    const connect = document.getElementById('serial-connect');
    const arm = document.getElementById('serial-arm');
    const statusNode = document.getElementById('serial-status');
    connect.disabled = true;
    try {
      serial.port = await navigator.serial.requestPort();
      await serial.port.open({ baudRate: CFG.serialBaudRate });
      serial.reader = serial.port.readable.getReader();
      statusNode.textContent = 'Sensor conectado';
      arm.disabled = false;
      let buffer = '';
      let discardLine = false;
      const decoder = new TextDecoder();
      while (true) {
        const packet = await serial.reader.read();
        if (packet.done) break;
        buffer += decoder.decode(packet.value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (!discardLine && line.length <= 256 && serial.armed &&
              tokens.has(line.trim().toUpperCase())) startIgnicion();
          discardLine = false;
        }
        if (buffer.length > 256) {
          buffer = '';
          discardLine = true;
        }
      }
    } catch (error) {
      if (error.name !== 'NotFoundError') UI.toast('Puerto serial interrumpido: ' + error.message, 'bad');
    } finally {
      if (serial.reader) {
        try { await serial.reader.cancel(); } catch {}
        try { serial.reader.releaseLock(); } catch {}
      }
      if (serial.port) await serial.port.close().catch(function () {});
      Object.assign(serial, { port: null, reader: null, armed: false, connecting: false });
      statusNode.textContent = 'Sin conectar';
      arm.textContent = 'Armar disparo del sensor';
      arm.disabled = true;
      connect.disabled = false;
    }
  }

  function setup() {
    document.getElementById('serial-connect').addEventListener('click', connectSerial);
    document.getElementById('ignicion-manual').addEventListener('click', function () { startIgnicion(); });
    document.getElementById('serial-arm').addEventListener('click', function (event) {
      Sound.enable();
      serial.armed = !serial.armed;
      event.currentTarget.textContent = serial.armed ? 'Desarmar disparo' : 'Armar disparo del sensor';
      if (serial.armed) projectFullscreen();
    });
    document.addEventListener('keydown', function (event) {
      const panel = document.querySelector('[data-panel="encendido"]');
      const tag = document.activeElement?.tagName;
      if (!event.repeat && event.code === 'Space' && panel && !panel.hidden &&
          !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tag)) {
        event.preventDefault();
        startIgnicion();
      }
    });
  }

  window.CIYA_IGNITE = {
    mount, status, serialStatus, renderSequence, start: startIgnicion, connect: connectSerial, setup
  };
})();
