(function () {
  'use strict';
  const key = 'ciya2026:draw:v2';
  const manualKey = 'ciya2026:draw:manual:v1';
  const event = 'ciya-navidad-2026';
  const maxWheelSlices = 12;
  const spinDurationMs = 4100;
  const personId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const ticketNumber = /^(?:CIYA-\d{19}|CIYA-2026-\d{6,})$/;

  // Los respaldos antiguos siguen siendo válidos, pero se comparan por el
  // consecutivo para no admitir el mismo boleto en dos formatos distintos.
  function ticketKey(number) {
    const legacy = /^CIYA-(\d{19})$/.exec(number);
    return legacy ? 'CIYA-2026-' + legacy[1].replace(/^0+/, '').padStart(6, '0') : number;
  }

  function validate(snapshot) {
    const careerIds = window.CIYA_DATA.carreras.map(function (career) { return career.id; });
    if (!snapshot || snapshot.version !== 2 || snapshot.event !== event ||
        (snapshot.awarded !== undefined && (!Array.isArray(snapshot.awarded) || !snapshot.awarded.every(function (id) {
          return typeof id === 'string' && personId.test(id);
        }))) ||
        (snapshot.wishes !== undefined && (!Array.isArray(snapshot.wishes) || !snapshot.wishes.every(function (wish) {
          return wish && ['nombre', 'rol', 'carrera', 'frase'].every(function (key) { return typeof wish[key] === 'string'; });
        }))) || !Number.isFinite(Date.parse(snapshot.sealedAt)) || !Array.isArray(snapshot.ranking) ||
        snapshot.ranking.length !== careerIds.length || !Array.isArray(snapshot.tickets)) {
      throw new Error('Selecciona un respaldo de escenario CIYA versión 2.');
    }
    const ids = new Set();
    snapshot.ranking.forEach(function (row) {
      if (!row || !careerIds.includes(row.id) || ids.has(row.id) ||
          !['puntos', 'juguetes', 'caramelos', 'total', 'donantes', 'puesto'].every(function (field) {
            return Number.isSafeInteger(row[field]) && row[field] >= 0;
          }) || (row.viveres !== undefined && (!Number.isSafeInteger(row.viveres) || row.viveres < 0)) ||
          row.total !== row.juguetes + row.caramelos || row.puntos !== row.juguetes * 5 + row.caramelos * 2) {
        throw new Error('El marcador del respaldo no es válido.');
      }
      ids.add(row.id);
    });
    if (snapshot.topDonationCourses !== undefined && (!Array.isArray(snapshot.topDonationCourses) ||
        !snapshot.topDonationCourses.every(function (course) {
          return course && careerIds.includes(course.carrera) &&
            typeof course.ciclo === 'string' && /^(nivelacion|ciclo[1-8])$/.test(course.ciclo) &&
            typeof course.paralelo === 'string' && /^[A-Z0-9]{1,12}$/.test(course.paralelo) &&
            ['juguetes', 'caramelos', 'viveres', 'total'].every(function (field) {
              return Number.isSafeInteger(course[field]) && course[field] >= 0;
            }) && course.total === course.juguetes + course.caramelos + course.viveres;
        }))) {
      throw new Error('El reporte de aportes del respaldo no es válido.');
    }
    const numbers = new Set();
    snapshot.tickets.forEach(function (ticket) {
      if (!ticket || !ticketNumber.test(ticket.number) || numbers.has(ticketKey(ticket.number)) ||
          typeof ticket.person !== 'string' || !personId.test(ticket.person) ||
          typeof ticket.nombre !== 'string' || !ticket.nombre.trim() || ticket.nombre.length > 120) {
        throw new Error('El respaldo contiene un boleto inválido o duplicado.');
      }
      numbers.add(ticketKey(ticket.number));
    });
    return snapshot;
  }

  function sameSnapshot(left, right) {
    return left.sealedAt === right.sealedAt && JSON.stringify(left.tickets) === JSON.stringify(right.tickets) &&
      JSON.stringify(left.ranking.map(({ viveres, ...row }) => row)) ===
      JSON.stringify(right.ranking.map(({ viveres, ...row }) => row));
  }

  function load() {
    const saved = localStorage.getItem(key);
    if (!saved) return null;
    const draw = JSON.parse(saved);
    validate(draw.snapshot);
    if (!Array.isArray(draw.history) || !Array.isArray(draw.excluded) || typeof draw.retry !== 'boolean' ||
      (draw.current && !draw.snapshot.tickets.some(function (ticket) { return ticket.number === draw.current.number; }))) {
      throw new Error('El avance guardado del sorteo no es válido.');
    }
    return draw;
  }

  function emptyDraw() {
    return { current: null, excluded: [], history: [], retry: false, lastWinner: null };
  }

  function loadManual() {
    const saved = sessionStorage.getItem(manualKey);
    if (!saved) return { ...emptyDraw(), source: 'manual', tickets: [], nextNumber: 1 };
    const draw = JSON.parse(saved);
    if (draw?.source !== 'manual' || !Array.isArray(draw.tickets) ||
        !Number.isSafeInteger(draw.nextNumber) || draw.nextNumber < 1 ||
        !Array.isArray(draw.history) || !Array.isArray(draw.excluded) || typeof draw.retry !== 'boolean' ||
        draw.tickets.some(function (ticket) {
          return !ticket || !/^MAN-\d{4,}$/.test(ticket.number) || ticket.person !== ticket.number ||
            Number(ticket.number.slice(4)) >= draw.nextNumber ||
            typeof ticket.nombre !== 'string' || !ticket.nombre.trim() || ticket.nombre.length > 120;
        }) ||
        (draw.current && !draw.tickets.some(function (ticket) { return ticket.number === draw.current.number; }))) {
      throw new Error('La lista manual guardada no es válida.');
    }
    return draw;
  }

  function save(draw) {
    if (draw.source === 'manual') sessionStorage.setItem(manualKey, JSON.stringify(draw));
    else localStorage.setItem(key, JSON.stringify(draw));
    return draw;
  }

  function install(snapshot, current) {
    validate(snapshot);
    const same = current && sameSnapshot(current.snapshot, snapshot);
    const previousAwards = current?.snapshot.awarded || [];
    const awarded = [...new Set([...previousAwards, ...(snapshot.awarded || [])])];
    const courseReport = snapshot.topDonationCourses ?? (same ? current.snapshot.topDonationCourses : undefined);
    if (same && awarded.length === previousAwards.length) {
      const updates = {};
      if (snapshot.ranking.some((row, index) =>
        row.viveres !== undefined && current.snapshot.ranking[index].viveres !== row.viveres
      )) updates.ranking = snapshot.ranking;
      if (JSON.stringify(courseReport) !== JSON.stringify(current.snapshot.topDonationCourses)) {
        updates.topDonationCourses = courseReport;
      }
      if (Object.keys(updates).length) return save({ ...current, snapshot: { ...current.snapshot, ...updates } });
      return current;
    }
    if (current && (current.current || current.retry)) throw new Error('Hay un sorteo iniciado con otro respaldo. Termina el giro antes de cargar el nuevo.');
    if (current && !same && Date.parse(snapshot.sealedAt) <= Date.parse(current.snapshot.sealedAt)) {
      throw new Error('Selecciona un respaldo con un cierre más reciente.');
    }
    const backup = { ...snapshot };
    if (courseReport !== undefined) backup.topDonationCourses = courseReport;
    if (awarded.length) backup.awarded = awarded;
    if (same || current?.history.length) return save({ ...current, snapshot: backup });
    return save({ ...emptyDraw(), snapshot: backup });
  }

  function nameKey(name) {
    return name.normalize('NFKC').toLowerCase();
  }

  function checkEditable(draw) {
    if (draw?.source !== 'manual') throw new Error('La lista manual no está disponible.');
    if (draw.current || draw.retry) throw new Error('Termina el giro actual para editar la lista.');
  }

  function addParticipant(draw, name) {
    checkEditable(draw);
    const nombre = name.trim().replace(/\s+/g, ' ');
    if (!nombre || nombre.length > 120) throw new Error('Escribe un nombre de 1 a 120 caracteres.');
    if (draw.tickets.some(function (ticket) { return nameKey(ticket.nombre) === nameKey(nombre); })) {
      throw new Error('Ese nombre ya está en la lista. Si son personas distintas, agrega otro nombre o apellido.');
    }
    const number = 'MAN-' + String(draw.nextNumber).padStart(4, '0');
    const ticket = { number, person: number, nombre };
    return save({ ...draw, tickets: [...draw.tickets, ticket], nextNumber: draw.nextNumber + 1 });
  }

  function removeParticipant(draw, number) {
    checkEditable(draw);
    if (!draw.tickets.some(function (ticket) { return ticket.number === number; })) return draw;
    if (draw.history.some(function (entry) { return entry.number === number && entry.estado === 'entregado'; })) {
      throw new Error('Este participante ya recibió un premio.');
    }
    return save({
      ...draw,
      tickets: draw.tickets.filter(function (ticket) { return ticket.number !== number; }),
      excluded: draw.excluded.filter(function (person) { return person !== number; })
    });
  }

  function eligible(draw) {
    if (!draw) return [];
    const excluded = new Set([...(draw.snapshot?.awarded || []), ...draw.excluded]);
    draw.history.forEach(function (result) { if (result.estado === 'entregado') excluded.add(result.person); });
    const tickets = draw.source === 'manual' ? draw.tickets : draw.snapshot?.tickets || [];
    return tickets.filter(function (ticket) { return !excluded.has(ticket.person); });
  }

  function wheelLayout(pool, index, page = 0) {
    const total = pool.length;
    const pageCount = Math.ceil(total / maxWheelSlices);
    const offset = index < 0
      ? Math.max(0, Math.min(page, pageCount - 1)) * maxWheelSlices
      : Math.min(Math.floor(index / maxWheelSlices) * maxWheelSlices, Math.max(0, total - maxWheelSlices));
    return {
      total,
      index: index,
      offset,
      names: pool.slice(offset, offset + maxWheelSlices).map(function (ticket) { return ticket.nombre; })
    };
  }

  function wheelPool(draw) {
    const winner = draw?.current || draw?.lastWinner;
    // Restore the delivered winner's tickets when opening the result again.
    const history = draw?.history || [];
    const last = history.at(-1);
    const pool = eligible(draw?.lastWinner && !draw.current && last?.estado === 'entregado' &&
      last.number === winner.number ? { ...draw, history: history.slice(0, -1) } : draw);
    if (!winner) return { pool, index: -1 };

    const index = pool.findIndex(function (ticket) { return ticket.number === winner.number; });
    if (index !== -1 || draw.current?.expiresAt === null) return { pool, index };

    // An older result can refer to a ticket missing from a replacement snapshot.
    const savedIndex = draw.wheel?.index;
    const position = Math.min(Number.isInteger(savedIndex) && savedIndex >= 0 ? savedIndex : pool.length, pool.length);
    pool.splice(position, 0, winner);
    return { pool, index: position };
  }

  function fullWheel(draw) {
    const { pool, index } = wheelPool(draw);
    return { total: pool.length, index, offset: 0, names: pool.map(function (ticket) { return ticket.nombre; }) };
  }

  function wheel(draw, page = 0) {
    const saved = draw?.wheel;
    const winner = draw?.current || draw?.lastWinner;
    const offset = saved?.offset ?? 0;
    if (winner && saved && Number.isSafeInteger(saved.total) && saved.total > 0 &&
        Number.isInteger(offset) && offset >= 0 && Array.isArray(saved.names) &&
        saved.names.length === Math.min(saved.total, maxWheelSlices) && offset + saved.names.length <= saved.total &&
        Number.isInteger(saved.index) && saved.index >= offset && saved.index < offset + saved.names.length &&
        saved.names.every(function (name) { return typeof name === 'string' && name.trim(); })) return { ...saved, offset };

    const { pool, index } = wheelPool(draw);
    return wheelLayout(pool, index, page);
  }

  function randomIndex(size) {
    const limit = 2 ** 32 - (2 ** 32 % size);
    const buffer = new Uint32Array(1);
    do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
    return buffer[0] % size;
  }

  function start(draw, now, prize) {
    if (!draw || draw.current) return draw;
    const pool = eligible(draw);
    if (!pool.length) return draw.retry ? save({ ...draw, retry: false, excluded: [] }) : draw;
    const index = randomIndex(pool.length);
    const chosen = pool[index];
    const reward = draw.retry ? draw.history.at(-1).premio : prize;
    return save({ ...draw, current: { ...chosen, premio: reward || 'Premio Sorpresa CIYA 2026',
      revealAt: now + spinDurationMs, expiresAt: null },
      wheel: wheelLayout(pool, index), retry: false, lastWinner: null });
  }

  function reveal(draw, now) {
    const pending = draw.current;
    if (!pending || pending.expiresAt !== null || now < pending.revealAt) return draw;
    return save({ ...draw, current: { ...pending, expiresAt: now + 45000 } });
  }

  function finish(draw, status, now) {
    if (!draw.current || draw.current.expiresAt === null) return draw;
    if (now >= draw.current.expiresAt) status = 'sin comparecencia';
    const record = { ...draw.current, estado: status, creado: now };
    const delivered = status === 'entregado';
    return save({ ...draw, current: null, lastWinner: delivered ? record : null,
      history: [...draw.history, record], excluded: delivered ? [] : [...draw.excluded, record.person], retry: !delivered });
  }

  // Limpieza: cancela el giro y deja todos los boletos disponibles salvo los
  // de quien ya recibió un premio, que se conserva entregado fuera del giro.
  function clean(draw) {
    const delivered = (draw?.history || []).filter(function (record) { return record.estado === 'entregado'; });
    if (draw?.source === 'manual') {
      return save({ ...emptyDraw(), source: 'manual', tickets: draw.tickets || [],
        nextNumber: draw.nextNumber, history: delivered });
    }
    if (!draw?.snapshot) throw new Error('No hay un sorteo para limpiar.');
    return save({ ...emptyDraw(), snapshot: draw.snapshot, history: delivered });
  }

  window.CIYA_DRAW = {
    validate, load, loadManual, install, addParticipant, removeParticipant,
    eligible, start, reveal, finish, clean, wheel, fullWheel, maxWheelSlices, spinDurationMs
  };
})();
