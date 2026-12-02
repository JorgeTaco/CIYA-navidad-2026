(function () {
  'use strict';

  const UI = window.CIYA_UI;
  const Data = window.CIYA_DATA;
  const Store = window.CIYA_STORE;
  const Sound = window.CIYA_SOUND;
  const esc = UI.escapeHtml;
  const ignicion = { count: 10, running: false, timer: null, step: -1, cue: null };

  function template() {
    return `
      <h2>Encendido 5 en 1</h2>
      <p class="muted">Inicia una cuenta regresiva de 10 segundos para proyectar la secuencia de las cinco carreras.</p>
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

  function setup() {
    document.getElementById('ignicion-manual').addEventListener('click', startIgnicion);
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
    mount, status, renderSequence, start: startIgnicion, setup
  };
})();
