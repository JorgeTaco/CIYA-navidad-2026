(function () {
  'use strict';

  const Draw = window.CIYA_DRAW;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const projections = new WeakMap();
  const center = 340;
  const radius = 258;
  const startAngle = -105;
  const svgNs = 'http://www.w3.org/2000/svg';

  // Marco, luces, lazo y puntero adaptados del HTML de referencia.
  const wheelArt = `
    <svg viewBox="0 0 760 680" class="stage-wheel-art" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="wheel-rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#a72c09"/>
          <stop offset="50%" stop-color="#bf380c"/>
          <stop offset="100%" stop-color="#a92c09"/>
        </linearGradient>
        <linearGradient id="wheel-red" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f94c40"/>
          <stop offset="100%" stop-color="#f44036"/>
        </linearGradient>
        <linearGradient id="wheel-ribbon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ed5148"/>
          <stop offset="30%" stop-color="#d52b2d"/>
          <stop offset="70%" stop-color="#bb2025"/>
          <stop offset="100%" stop-color="#94171c"/>
        </linearGradient>
        <linearGradient id="wheel-ribbon-dark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#92161b"/>
          <stop offset="45%" stop-color="#df3839"/>
          <stop offset="100%" stop-color="#a71b21"/>
        </linearGradient>
        <radialGradient id="wheel-knot">
          <stop offset="0%" stop-color="#dc3435"/>
          <stop offset="100%" stop-color="#a31820"/>
        </radialGradient>
        <filter id="wheel-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#771c14" flood-opacity=".18"/>
        </filter>
        <clipPath id="wheel-clip">
          <circle cx="340" cy="340" r="258"/>
        </clipPath>
      </defs>
      <circle cx="340" cy="340" r="318" fill="url(#wheel-rim)"/>
      <circle cx="340" cy="340" r="301" fill="#c33a13"/>
      <circle cx="340" cy="340" r="284" fill="#d64120"/>
      <circle cx="340" cy="340" r="273" fill="#cc3833"/>
      <circle cx="340" cy="340" r="264" fill="#e45b51"/>
      <g id="wheel-lights"/>
      <g id="wheel-disc" clip-path="url(#wheel-clip)">
        <g id="wheel-slices"/>
        <circle cx="340" cy="340" r="251" fill="none" stroke="#000000" stroke-opacity=".055" stroke-width="14"/>
      </g>
      <circle cx="340" cy="340" r="56" fill="#b7350d"/>
      <circle cx="340" cy="340" r="45" fill="#d5531d"/>
      <g id="wheel-bow" transform="translate(340 330) scale(1.12)" filter="url(#wheel-shadow)">
        <path d="M -15 12 C -36 37 -42 75 -31 111 L -14 87 L -6 115 C -9 74 7 41 11 19 Z" fill="url(#wheel-ribbon-dark)" stroke="#a71d22" stroke-width="2"/>
        <path d="M 15 12 C 36 37 42 75 31 111 L 14 87 L 6 115 C 9 74 -7 41 -11 19 Z" fill="url(#wheel-ribbon-dark)" stroke="#a71d22" stroke-width="2"/>
        <path d="M -12 25 Q -29 60 -22 96" fill="none" stroke="#ef6558" stroke-width="3" opacity=".7"/>
        <path d="M 12 25 Q 29 60 22 96" fill="none" stroke="#ef6558" stroke-width="3" opacity=".7"/>
        <path d="M -9 -7 C -26 -20 -38 -44 -57 -52 C -68 -57 -73 -43 -79 -28 C -85 -13 -91 -1 -79 10 C -65 24 -33 16 -9 8 Z" fill="url(#wheel-ribbon)" stroke="#a51b23" stroke-width="2.5"/>
        <path d="M 9 -7 C 26 -20 38 -44 57 -52 C 68 -57 73 -43 79 -28 C 85 -13 91 -1 79 10 C 65 24 33 16 9 8 Z" fill="url(#wheel-ribbon)" stroke="#a51b23" stroke-width="2.5"/>
        <path d="M -9 4 C -36 6 -72 12 -83 30 C -91 45 -71 67 -60 73 C -44 82 -26 46 -7 18 Z" fill="url(#wheel-ribbon)" stroke="#a51b23" stroke-width="2.5"/>
        <path d="M 9 4 C 36 6 72 12 83 30 C 91 45 71 67 60 73 C 44 82 26 46 7 18 Z" fill="url(#wheel-ribbon)" stroke="#a51b23" stroke-width="2.5"/>
        <g fill="none" stroke="#f47768" stroke-width="2" opacity=".65">
          <path d="M -17 -7 Q -36 -26 -57 -46 Q -70 -45 -78 -11"/>
          <path d="M 17 -7 Q 36 -26 57 -46 Q 70 -45 78 -11"/>
          <path d="M -16 12 Q -68 18 -76 34 Q -78 52 -61 65"/>
          <path d="M 16 12 Q 68 18 76 34 Q 78 52 61 65"/>
        </g>
        <g fill="none" stroke="#97171e" stroke-width="2" opacity=".5">
          <path d="M -12 0 Q -47 -25 -65 -20"/>
          <path d="M 12 0 Q 47 -25 65 -20"/>
          <path d="M -12 9 Q -50 18 -63 43"/>
          <path d="M 12 9 Q 50 18 63 43"/>
        </g>
        <ellipse cx="0" cy="5" rx="17" ry="13" fill="url(#wheel-knot)" stroke="#a31d21" stroke-width="2"/>
        <path d="M -10 -2 Q 0 -7 10 -2" fill="none" stroke="#f16459" stroke-width="1.5" opacity=".6"/>
      </g>
      <g id="wheel-pointer">
        <path d="M 600 341 Q 596 354 611 365 L 659 403 Q 677 418 687 400 L 692 388 L 760 391 L 760 309 L 690 316 Q 687 290 667 294 Z" fill="#084725"/>
        <path d="M 600 340 Q 596 330 610 317 L 655 279 Q 678 260 688 281 L 690 298 L 760 288 L 760 371 L 690 366 L 684 382 Q 676 399 660 389 L 611 354 Q 601 348 600 340 Z" fill="#105f32"/>
        <ellipse cx="662" cy="294" rx="17" ry="10" transform="rotate(-43 662 294)" fill="#f4f8ed"/>
        <circle cx="643" cy="311" r="4" fill="#f4f8ed"/>
      </g>
    </svg>`;

  function svg(tag, attrs) {
    const element = document.createElementNS(svgNs, tag);
    Object.entries(attrs).forEach(function ([key, value]) { element.setAttribute(key, value); });
    return element;
  }

  function point(angle, distance) {
    const radians = angle * Math.PI / 180;
    return [center + Math.cos(radians) * distance, center + Math.sin(radians) * distance];
  }

  function normalize(angle) {
    return ((angle % 360) + 360) % 360;
  }

  function slicesFor(names) {
    const count = names.length || Draw.maxWheelSlices;
    return Array.from({ length: count }, function (_, index) {
      return {
        label: names[index] || '',
        start: startAngle + index * 360 / count,
        end: startAngle + (index + 1) * 360 / count
      };
    });
  }

  function midpoint(slice) {
    return (slice.start + slice.end) / 2;
  }

  function createProjection(container, spin, finishPrize) {
    container.innerHTML = '<div class="stage-wheel-figure">' + wheelArt +
      '<button type="button" class="stage-wheel-trigger" aria-label="Girar ruleta" disabled></button></div>' +
      '<div class="stage-wheel-side">' +
      '<div class="stage-wheel-result" role="status"><p class="stage-wheel-status"></p>' +
      '<h3 class="stage-wheel-winner" hidden></h3><p class="stage-wheel-ticket" hidden></p>' +
      '<p class="stage-wheel-prize" hidden></p></div>' +
      '<p class="stage-wheel-deadline" role="timer" hidden></p>' +
      '<div class="stage-wheel-actions" hidden>' +
      '<button type="button" class="btn primary stage-wheel-spin">Girar ruleta</button>' +
      '<button type="button" class="btn primary stage-wheel-delivered">Premio entregado</button>' +
      '<button type="button" class="btn danger stage-wheel-absent">Ausente · volver a girar</button></div>' +
      '<p class="stage-wheel-visible" hidden></p>' +
      '<button type="button" class="btn ghost small stage-wheel-more" hidden>Siguiente grupo de nombres</button></div>';
    const lights = container.querySelector('#wheel-lights');
    for (let index = 0; index < 24; index++) {
      const [cx, cy] = point(-92 + index * 15, 301);
      lights.append(svg('circle', { cx, cy, r: 11, fill: '#df9472' }),
        svg('circle', { cx, cy, r: 8, fill: '#fffdf8' }));
    }
    const state = {
      disc: container.querySelector('#wheel-disc'),
      slices: container.querySelector('#wheel-slices'),
      trigger: container.querySelector('.stage-wheel-trigger'),
      status: container.querySelector('.stage-wheel-status'),
      winner: container.querySelector('.stage-wheel-winner'),
      ticket: container.querySelector('.stage-wheel-ticket'),
      prize: container.querySelector('.stage-wheel-prize'),
      deadline: container.querySelector('.stage-wheel-deadline'),
      actions: container.querySelector('.stage-wheel-actions'),
      spin: container.querySelector('.stage-wheel-spin'),
      delivered: container.querySelector('.stage-wheel-delivered'),
      absent: container.querySelector('.stage-wheel-absent'),
      visible: container.querySelector('.stage-wheel-visible'),
      more: container.querySelector('.stage-wheel-more'),
      angle: 0,
      page: 0
    };
    state.trigger.addEventListener('click', spin);
    state.spin.addEventListener('click', spin);
    state.delivered.addEventListener('click', function () { finishPrize('entregado', state.draw?.current); });
    state.absent.addEventListener('click', function () { finishPrize('ausente', state.draw?.current); });
    state.more.addEventListener('click', function () {
      state.page = (state.page + 1) % state.pageCount;
      displayWheel(state, state.draw, false);
    });
    return state;
  }

  function fitText(row, value) {
    row.textContent = value;
    if (row.getComputedTextLength() <= 105) return;
    const chars = Array.from(value.normalize('NFC'));
    let low = 0;
    let high = chars.length;
    while (low < high) {
      const middle = Math.floor((low + high + 1) / 2);
      row.textContent = chars.slice(0, middle).join('').trimEnd() + '…';
      if (row.getComputedTextLength() <= 105) low = middle;
      else high = middle - 1;
    }
    row.textContent = chars.slice(0, low).join('').trimEnd() + '…';
  }

  function addLabel(group, slice, rotation, fill) {
    if (!slice.label) return;
    const words = slice.label.trim().split(/\s+/);
    const lines = words.length > 1 ? [words[0], words.at(-1)] : [slice.label];
    const middle = midpoint(slice);
    const orientation = normalize(middle + rotation);
    const flip = orientation > 90 && orientation < 270 ? 180 : 0;
    const [x, y] = point(middle, 181);
    const halfWidth = Math.min(Math.PI / 3, (slice.end - slice.start) * Math.PI / 360);
    const clearHeight = 2 * 128 * Math.tan(halfWidth) * .84;
    const size = Math.max(.6, Math.min(23, Math.floor(clearHeight / (lines.length * 1.15))));
    const text = svg('text', {
      transform: 'translate(' + x + ' ' + y + ') rotate(' + (middle + flip) + ')',
      fill, 'font-size': size, 'font-weight': 700,
      'text-anchor': 'middle', 'dominant-baseline': 'middle'
    });
    group.append(text);
    if (fill === '#fff8ed') {
      text.setAttribute('stroke', '#84261b');
      text.setAttribute('stroke-width', '1.35');
    }
    lines.forEach(function (line, index) {
      const span = svg('tspan', { x: 0, y: (index - (lines.length - 1) / 2) * size * 1.1 });
      text.append(span);
      fitText(span, line);
    });
  }

  function paintSlices(state, slices, rotation, selected) {
    state.slices.replaceChildren();
    slices.forEach(function (slice, index) {
      const winning = slice === selected;
      const red = index % 2 === 1;
      const fill = winning ? '#ffe4a9' : red ? 'url(#wheel-red)' : '#fffdf9';
      const group = svg('g', { class: winning ? 'stage-wheel-selected' : 'stage-wheel-slice' });
      const arc = slice.end - slice.start;
      if (arc === 360) {
        group.append(svg('circle', { cx: center, cy: center, r: radius, fill }));
      } else {
        group.append(svg('path', {
          fill,
          d: 'M ' + center + ' ' + center + ' L ' + point(slice.start, radius).join(' ') +
            ' A ' + radius + ' ' + radius + ' 0 ' + (arc > 180 ? 1 : 0) + ' 1 ' +
            point(slice.end, radius).join(' ') + ' Z'
        }));
      }
      state.slices.append(group);
      addLabel(group, slice, rotation, red && !winning ? '#fff8ed' : '#153c2c');
    });
  }

  function paintFullWheel(state, slices, rotation, selected) {
    const width = 760;
    const height = 680;
    const scale = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    const canvas = document.createElement('canvas');
    canvas.className = 'stage-wheel-canvas';
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    if (!context) return false;

    context.scale(canvas.width / width, canvas.height / height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const red = context.createLinearGradient(0, center - radius, 0, center + radius);
    red.addColorStop(0, '#f94c40');
    red.addColorStop(1, '#f44036');
    const radians = Math.PI / 180;
    const fontSize = Math.max(.7, Math.min(21, 720 / slices.length));
    context.font = '700 ' + fontSize + 'px Arial, sans-serif';

    slices.forEach(function (slice, index) {
      const winning = slice === selected;
      const redSlice = index % 2 === 1;
      context.beginPath();
      context.moveTo(center, center);
      context.arc(center, center, radius, slice.start * radians, slice.end * radians);
      context.closePath();
      context.fillStyle = winning ? '#ffe4a9' : redSlice ? red : '#fffdf9';
      context.fill();

      if (!slice.label) return;
      const middle = midpoint(slice);
      const orientation = normalize(middle + rotation);
      const flip = orientation > 90 && orientation < 270 ? 180 : 0;
      const [x, y] = point(middle, 182);
      context.save();
      context.translate(x, y);
      context.rotate((middle + flip) * radians);
      context.fillStyle = redSlice && !winning ? '#fff8ed' : '#153c2c';
      context.fillText(slice.label, 0, 0, 116);
      context.restore();
    });

    const layer = svg('foreignObject', { width, height });
    layer.append(canvas);
    state.slices.replaceChildren(layer);
    return true;
  }

  function turnWheel(state, current, spinning, angle) {
    const spinKey = spinning ? current.number + ':' + current.revealAt : '';
    if (state.spinKey === spinKey && state.angle === angle) return;
    const from = state.angle;
    state.animation?.cancel();
    state.spinKey = spinKey;
    state.angle = angle;
    state.disc.style.transform = 'rotate(' + (spinning ? from : angle) + 'deg)';
    if (!spinning || motion.matches || !state.disc.animate) return;

    const target = from + 6 * 360 + normalize(angle - from);
    state.animation = state.disc.animate([
      { transform: 'rotate(' + from + 'deg)' }, { transform: 'rotate(' + target + 'deg)' }
    ], { duration: Draw.spinDurationMs, easing: 'cubic-bezier(.12,.65,.2,1)', fill: 'both' });
    state.animation.currentTime = Math.max(0, Date.now() - (current.revealAt - Draw.spinDurationMs));
  }

  function showText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function displayWheel(state, draw, fullscreen) {
    state.draw = draw;
    const current = draw?.current;
    const spinning = current?.expiresAt === null;
    const result = current || draw?.lastWinner;
    const round = result ? result.number + ':' + result.revealAt : '';
    if (round !== state.round) {
      state.round = round;
      state.roundLayout = null;
      state.fullRoundLayout = null;
      state.roundDraw = null;
    }

    if (!state.roundDraw && current && (draw.snapshot || draw.tickets)) state.roundDraw = draw;
    const drawForLayout = state.roundDraw || draw;
    let layout = fullscreen
      ? state.fullRoundLayout || Draw.fullWheel(drawForLayout)
      : state.roundLayout || Draw.wheel(drawForLayout, state.page);
    if (round && !spinning && layout.index < 0 && drawForLayout !== draw) {
      layout = fullscreen ? Draw.fullWheel(draw) : Draw.wheel(draw, state.page);
    }
    if (round && layout.index >= 0) {
      if (fullscreen) state.fullRoundLayout = layout;
      else state.roundLayout = layout;
    }
    const index = layout.index < 0 ? -1 : layout.index - layout.offset;
    const angle = index < 0 ? 0 : normalize(-(startAngle + (index + .5) * 360 / layout.names.length));
    const picture = fullscreen + ':' + angle + ':' + (index >= 0 && !spinning);
    const previous = state.paintedNames;
    if (picture !== state.picture || (previous !== layout.names &&
      (previous?.length !== layout.names.length || layout.names.some(function (name, index) { return name !== previous[index]; })))) {
      const slices = slicesFor(layout.names);
      const highlight = spinning || index < 0 ? null : slices[index];
      if (!fullscreen || !paintFullWheel(state, slices, angle, highlight)) paintSlices(state, slices, angle, highlight);
      state.picture = picture;
      state.paintedNames = layout.names;
    }
    turnWheel(state, current, spinning, angle);

    state.pageCount = Math.ceil(layout.total / Draw.maxWheelSlices);
    state.more.hidden = fullscreen || Boolean(result) || state.pageCount < 2;
    if (!fullscreen && !result) state.page = Math.floor(layout.offset / Draw.maxWheelSlices);
    state.visible.hidden = fullscreen || layout.total <= Draw.maxWheelSlices;
    showText(state.visible, !state.visible.hidden ?
      'Boletos visibles ' + (layout.offset + 1) + ' a ' + (layout.offset + layout.names.length) +
        ' de ' + layout.total + (result ? ' en este giro.' : '. Todos participan.') : '');
    return layout;
  }

  function render(container, draw, { spin, finishPrize, canSpin, canFinishPrize, officialMessage }) {
    let state = projections.get(container);
    if (!state) {
      state = createProjection(container, spin, finishPrize);
      projections.set(container, state);
    }

    const current = draw?.current;
    const spinning = current?.expiresAt === null;
    const winner = spinning ? null : current || draw?.lastWinner;
    const fullscreen = document.fullscreenElement?.contains(container) === true;
    const layout = displayWheel(state, draw, fullscreen);
    container.classList.toggle('is-spinning', spinning);
    container.classList.toggle('has-winner', Boolean(winner));
    state.trigger.tabIndex = fullscreen ? -1 : 0;
    state.trigger.disabled = state.spin.disabled = !canSpin;
    const deciding = Boolean(current && !spinning);
    // En teléfono no se puede depender de pantalla completa para entregar o
    // repetir el giro; los controles también viven en la proyección compacta.
    const compact = window.matchMedia && window.matchMedia('(max-width: 620px)').matches;
    state.actions.hidden = !fullscreen && !compact;
    state.spin.hidden = deciding;
    state.delivered.hidden = state.absent.hidden = !deciding;
    state.delivered.disabled = state.absent.disabled = !canFinishPrize;
    showText(state.status, winner ? 'Ganador' : spinning ? 'Girando…' :
      (!draw || (!draw.snapshot && draw.source !== 'manual')) ? (officialMessage || 'Carga el respaldo sellado para comenzar.') :
        layout.total ? 'Listo para girar' : draw.source === 'manual' && !draw.tickets.length ?
          'Agrega participantes para comenzar.' : 'No quedan boletos elegibles.');

    state.winner.hidden = state.ticket.hidden = !winner;
    const name = winner?.nombre || '';
    state.winner.dataset.size = name.length > 80 ? 'extra-long' : name.length > 50 ? 'long' : '';
    showText(state.winner, name);
    showText(state.ticket, winner?.number || '');
    const prize = (winner || current)?.premio;
    state.prize.hidden = !prize;
    showText(state.prize, prize ? 'Premio · ' + prize : '');
    const seconds = winner && current ? Math.max(0, Math.ceil((current.expiresAt - Date.now()) / 1000)) : null;
    state.deadline.hidden = seconds === null;
    showText(state.deadline, seconds === null ? '' : 'Preséntate en ' + seconds + ' s');
  }

  window.CIYA_WHEEL = { render };
})();
