window.CIYA_DATA = {
  evento: {
    nombre: 'CIYA 4.0 Ingenio que Ilumina la Navidad 2026',
    lema: '5 carreras, 1 energía solidaria',
    fecha: 'Viernes 4 de diciembre de 2026',
    fechaISO: '2026-12-04',
    lugar: 'Hall Principal e instalaciones de la Facultad CIYA',
    plataforma: 'Aplicación Web Responsive CIYA Navidad 2026'
  },
  carreras: [
    { id: 'electricidad', nombre: 'Electricidad', sigla: 'EL', icono: '⚡', color: '#ffd166', aula: '20 a la 26' },
    { id: 'electromecanica', nombre: 'Electromecánica', sigla: 'EM', icono: '⚙', color: '#ff8c42', aula: '9 a la 13' },
    { id: 'industrial', nombre: 'Industrial', sigla: 'IN', icono: '🏭', color: '#ef476f', aula: '15 a la 19' },
    { id: 'hidraulica', nombre: 'Hidráulica', sigla: 'HI', icono: '💧', color: '#4cc9f0', aula: '1 a la 4' },
    { id: 'sistemas', nombre: 'Sistemas y Software', sigla: 'SY', icono: '💻', color: '#06d6a0', aula: '5 a la 8' }
  ],
  ciclos: [
    { id: 'nivelacion', nombre: 'Nivelación' },
    { id: 'ciclo1', nombre: '1er ciclo' },
    { id: 'ciclo2', nombre: '2do ciclo' },
    { id: 'ciclo3', nombre: '3er ciclo' },
    { id: 'ciclo4', nombre: '4to ciclo' },
    { id: 'ciclo5', nombre: '5to ciclo' },
    { id: 'ciclo6', nombre: '6to ciclo' },
    { id: 'ciclo7', nombre: '7mo ciclo' },
    { id: 'ciclo8', nombre: '8vo ciclo' }
  ],
  categoriasVillancicos: [
    'Acústico / Rock Navideño',
    'Villancico Parodia CIYA',
    'Coro de Carrera'
  ],
  criteriosVillancicos: [
    { id: 'creatividad', nombre: 'Creatividad e identidad CIYA', detalle: 'Originalidad en arreglos, adaptación de textos y vinculación temática con la ingeniería.', peso: 30 },
    { id: 'musical', nombre: 'Afinación, ritmo y desempeño musical', detalle: 'Calidad vocal, precisión rítmica, acople instrumental y dominio técnico escénico.', peso: 30 },
    { id: 'escena', nombre: 'Puesta en escena y vestuario', detalle: 'Coordinación dinámica, indumentaria festiva y proyección estética del conjunto.', peso: 20 },
    { id: 'aplauso', nombre: 'Respuesta del público (Aplausómetro)', detalle: 'Intensidad del respaldo medida objetivamente mediante decibelímetro en tiempo real.', peso: 20 }
  ],
  criteriosPuertas: [
    { id: 'creatividad', nombre: 'Creatividad e identidad de carrera', detalle: 'Coherencia entre símbolos navideños y elementos de la carrera.', peso: 30 },
    { id: 'sostenibilidad', nombre: 'Sostenibilidad y uso de reciclaje', detalle: 'Aprovechamiento de materiales reciclados o de bajo impacto ambiental.', peso: 30 },
    { id: 'estetica', nombre: 'Estética, impacto visual y acabado', detalle: 'Prolijidad técnica, armonía del diseño y volumen visual.', peso: 25 },
    { id: 'equipo', nombre: 'Trabajo en equipo y cumplimiento de normas', detalle: 'Colaboración en la ejecución y observancia de las reglas de seguridad.', peso: 15 }
  ],
  secuenciaEncendido: ['industrial', 'hidraulica', 'electromecanica', 'sistemas', 'electricidad'],
  frasesLinterna: [
    'Feliz Navidad CIYA',
    'Orgullo Industrial',
    'Compilando el 2027',
    '5 carreras, 1 energía',
    'Ingenio que ilumina',
    'Cero errores, mucha luz'
  ],
  cronograma: [
    { fase: 'previo', hora: '07:00 – 17:45', bloque: 'Recepción Solidaria, Donaciones y Canje de QR', detalle: 'Registro de asistentes, recepción de bienes y cierre del sistema QR.' },
    { fase: 'previo', hora: '15:00', bloque: 'Cierre de montaje de Puertas Decoradas', detalle: 'Término del plazo formal de intervención para las cinco carreras.' },
    { fase: 'previo', hora: '15:30 – 16:45', bloque: 'Evaluación de Puertas Decoradas', detalle: 'Recorrido formal de inspección por parte del jurado calificador.' },
    { fase: 'escenario', hora: '18:00 – 18:30', bloque: 'Acto inaugural', detalle: 'Palabras de bienvenida a cargo de las autoridades de la Facultad CIYA.' },
    { id: 'villancicos', fase: 'escenario', hora: '18:30 – 19:10', bloque: 'Concurso de Villancicos “CIYA tiene Talento”', detalle: 'Presentaciones sobre escenario (límite de 3 minutos por intervención).' },
    { id: 'linterna', fase: 'escenario', hora: '19:10 – 19:30', bloque: 'Mensaje Institucional, Mar de Linternas y Encendido', detalle: 'Acto central y encendido sincronizado del Árbol Navideño CIYA 2026.' },
    { fase: 'escenario', hora: '19:30 – 20:00', bloque: 'Premiación y Gran Sorteo Digital', detalle: 'Adjudicación de reconocimientos y ejecución de la Ruleta Digital.' },
    { fase: 'cierre', hora: '20:00 – 20:30', bloque: 'Estación de Recarga Térmica y Cierre', detalle: 'Distribución de alimentos tradicionales, registro fotográfico y conclusión.' }
  ]
};
