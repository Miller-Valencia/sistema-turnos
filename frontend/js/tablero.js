/**
 * Tablero de hoy: lo que pasa en UN día, a simple vista.
 * Quién trabaja en cada jornada (y quién está en turno ahora mismo),
 * qué puestos quedaron sin cubrir y quién no trabaja.
 *
 * Usa los mismos datos que el calendario: el día que se ve siempre está
 * dentro de la semana cargada en "estado" (ver cambiarDia).
 */

/* (El cambio entre vistas está en sesion.js: mostrarVista) */

/* ============================================================
   CAMBIAR DE DÍA
   ============================================================ */

/** La fecha de hoy a las 00:00 (sin hora, para poder comparar días) */
function hoySinHora() {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return hoy;
}

/** Avanza (+1) o retrocede (-1) días. Con 0 recarga el día actual. */
function cambiarDia(cantidad) {
  estado.diaTablero = sumarDias(estado.diaTablero, cantidad);
  // La semana cargada pasa a ser la del día: así el panel y las horas de la semana siguen funcionando
  estado.lunes = obtenerLunes(estado.diaTablero);
  renderizarCalendario(); // pide los datos y, al final, llama a renderizarTablero
}

/** Botón "Hoy" */
function irAHoy() {
  estado.diaTablero = hoySinHora();
  cambiarDia(0);
}

/* ============================================================
   DIBUJAR EL TABLERO
   ============================================================ */

/** Minutos desde la medianoche de este momento: 13:05 -> 785 */
function minutosAhora() {
  const ahora = new Date();
  return ahora.getHours() * 60 + ahora.getMinutes();
}

/**
 * En qué va un turno de hoy: "antes" (aún no empieza), "ahora" o "termino".
 * Si el día no es hoy, devuelve null (no tiene sentido hablar de "ahora").
 */
function momentoDelTurno(turno, esHoy) {
  if (!esHoy) return null;
  const ahora = minutosAhora();
  if (ahora < aMinutos(turno.horaInicio)) return "antes";
  if (ahora < aMinutos(turno.horaFin)) return "ahora";
  return "termino";
}

/** Dibuja todo el tablero con lo que ya está en "estado" */
function renderizarTablero() {
  const fechaISO = aFechaISO(estado.diaTablero);
  // Mientras llega la semana del día (o si el calendario cambió de semana), no hay nada que dibujar
  if (!estado.dias.some((fecha) => aFechaISO(fecha) === fechaISO)) return;

  const esHoy = fechaISO === aFechaISO(new Date());
  estado.tableroMostrabaHoy = esHoy; // para saltar al día nuevo a medianoche (ver app.js)
  elementos.tableroTitulo.textContent = esHoy ? "Tablero de hoy" : "Tablero del día";
  const fechaLarga = formatearFechaLarga(estado.diaTablero);
  elementos.tableroFecha.textContent = esHoy ? `Hoy, ${fechaLarga}` : fechaLarga.replace(/^./, (l) => l.toUpperCase());
  elementos.botonDiaHoy.disabled = esHoy;

  // Lo que hace cada persona ese día, separado en grupos
  const turnos = [];
  const ausencias = [];
  const descansos = [];
  const sinProgramar = [];
  const enOtroEquipo = []; // personal del equipo prestado ese día a otro equipo
  for (const persona of filasDelEquipo()) {
    const asignacion = asignacionDe(persona.id, fechaISO);
    // Las visitas (prestadas de otro equipo) solo cuentan el día que trabajan aquí
    if (esVisitante(persona) && (!asignacion || esDeOtroEquipo(asignacion))) continue;
    // El apoyo solo cuenta el día que viene (si no hay apoyo, no es "sin programar")
    if (esApoyo(persona) && !asignacion) continue;

    if (!asignacion) sinProgramar.push({ persona });
    else if (esDeOtroEquipo(asignacion)) enOtroEquipo.push({ persona, asignacion });
    else if (asignacion.tipo === TIPOS_DIA.TURNO) turnos.push({ persona, asignacion });
    else if (asignacion.tipo === TIPOS_DIA.DESCANSO) descansos.push({ persona, asignacion });
    else ausencias.push({ persona, asignacion });
  }

  const sinCubrir = puestosLibres(fechaISO);

  renderizarIndicadoresTablero({ turnos, ausencias, descansos, sinProgramar, sinCubrir, esHoy });
  renderizarJornadas(turnos, esHoy);
  renderizarSinCubrir(sinCubrir);
  renderizarNoTrabajan({ ausencias, descansos, sinProgramar, enOtroEquipo });
}

/** Los 4 cuadros de arriba */
function renderizarIndicadoresTablero({ turnos, ausencias, descansos, sinProgramar, sinCubrir, esHoy }) {
  const [enTurno, ausente, descanso, cobertura] = elementos.tableroIndicadores.children;

  if (esHoy) {
    const ahora = turnos.filter(({ asignacion }) => momentoDelTurno(asignacion, true) === "ahora").length;
    pintarIndicador(enTurno, {
      titulo: "En turno ahora",
      numero: ahora,
      detalle: `De ${turnos.length} que trabajan hoy`,
      variante: "blanco",
    });
  } else {
    pintarIndicador(enTurno, {
      titulo: "Trabajan este día",
      numero: turnos.length,
      detalle: `De ${estado.personal.length} personas en total`,
      variante: "blanco",
    });
  }

  const total = puestosACubrir(estado.puestos).length;
  pintarIndicador(cobertura, {
    titulo: "Puestos sin cubrir",
    numero: sinCubrir.length,
    detalle: sinCubrir.length > 0 ? `De ${total} puestos: requieren atención` : `Los ${total} puestos tienen a alguien`,
    variante: sinCubrir.length > 0 ? "alerta" : "ok",
  });

  // "2 Incapacidad · 1 Vacaciones": cuántas ausencias hay de cada tipo
  const porTipo = new Map();
  for (const { asignacion } of ausencias) {
    const nombre = nombreTipoAusencia(asignacion.tipoAusencia);
    porTipo.set(nombre, (porTipo.get(nombre) ?? 0) + 1);
  }
  pintarIndicador(ausente, {
    titulo: "Ausencias",
    numero: ausencias.length,
    detalle:
      ausencias.length > 0
        ? [...porTipo].map(([nombre, cantidad]) => `${cantidad} ${nombre}`).join(" · ")
        : "Nadie ausente",
    variante: "blanco",
  });

  pintarIndicador(descanso, {
    titulo: "Descansos",
    numero: descansos.length,
    detalle: sinProgramar.length > 0 ? `${sinProgramar.length} sin programar` : "Todos programados",
    variante: "blanco",
  });
}

/** Una columna por jornada (AM, Día, PM) con las tarjetas de quienes trabajan */
function renderizarJornadas(turnos, esHoy) {
  if (turnos.length === 0) {
    const vacio = document.createElement("p");
    vacio.className = "tablero__vacio";
    vacio.textContent = "Este día no tiene turnos programados. Prográmalos desde el Calendario.";
    elementos.tableroJornadas.replaceChildren(vacio);
    return;
  }

  elementos.tableroJornadas.replaceChildren(
    ...Object.keys(JORNADAS).map((jornada) => {
      // Los de esta jornada, ordenados por hora de entrada y luego por puesto
      const deLaJornada = turnos
        .filter(({ asignacion }) => obtenerJornada(asignacion.horaInicio) === jornada)
        .sort(
          (a, b) =>
            a.asignacion.horaInicio.localeCompare(b.asignacion.horaInicio) ||
            buscarPuesto(a.asignacion.puestoId).nombre.localeCompare(buscarPuesto(b.asignacion.puestoId).nombre)
        );

      const columna = document.createElement("section");
      columna.className = `jornada jornada--${jornada.toLowerCase()}`;
      columna.setAttribute("aria-label", `Jornada ${JORNADAS[jornada]}`);

      const encabezado = document.createElement("header");
      encabezado.className = "jornada__encabezado";
      const titulo = document.createElement("h3");
      titulo.className = "jornada__titulo";
      titulo.textContent = JORNADAS[jornada];
      const cantidad = document.createElement("span");
      cantidad.className = "jornada__cantidad";
      cantidad.textContent = deLaJornada.length;
      cantidad.setAttribute("aria-label", `${deLaJornada.length} personas`);
      encabezado.append(titulo, cantidad);

      // Desde la primera entrada hasta la última salida de la jornada
      if (deLaJornada.length > 0) {
        const entradas = deLaJornada.map(({ asignacion }) => asignacion.horaInicio).sort();
        const salidas = deLaJornada.map(({ asignacion }) => asignacion.horaFin).sort();
        const rango = document.createElement("span");
        rango.className = "jornada__rango";
        rango.textContent = formatearHorario(entradas[0], salidas[salidas.length - 1]);
        encabezado.append(rango);
      }

      const lista = document.createElement("ul");
      lista.className = "jornada__lista";
      if (deLaJornada.length === 0) {
        const vacio = document.createElement("li");
        vacio.className = "jornada__vacio";
        vacio.textContent = "Nadie en esta jornada";
        lista.append(vacio);
      }
      for (const { persona, asignacion } of deLaJornada) {
        const item = document.createElement("li");
        item.append(crearTarjetaHoy(persona, asignacion, momentoDelTurno(asignacion, esHoy)));
        lista.append(item);
      }

      columna.append(encabezado, lista);
      return columna;
    })
  );
}

/** Tarjeta de una persona con turno: avatar, nombre, puesto, horario y si está en turno */
function crearTarjetaHoy(persona, asignacion, momento) {
  const puesto = buscarPuesto(asignacion.puestoId);
  const horario = `${formatearHorario(asignacion.horaInicio, asignacion.horaFin)} · ${horasDe(asignacion)} h`;

  // Es un botón con data-persona-id y data-fecha, igual que las celdas del calendario
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = momento === "termino" ? "tarjeta-hoy tarjeta-hoy--termino" : "tarjeta-hoy";
  boton.dataset.personaId = persona.id;
  boton.dataset.fecha = asignacion.fecha;

  const texto = document.createElement("span");
  texto.className = "tarjeta-hoy__texto";
  const nombre = document.createElement("strong");
  nombre.className = "tarjeta-hoy__nombre";
  const quien = nombreEnAsignacion(persona, asignacion); // el apoyo sale con el nombre de quien vino
  nombre.textContent = quien;
  const nombrePuesto = document.createElement("span");
  nombrePuesto.className = "tarjeta-hoy__puesto";
  // Si viene prestada de otro equipo, se dice de cuál
  nombrePuesto.textContent = persona.equipoId !== estado.equipo.id
    ? `${puesto.nombre} · prestada de ${nombreEquipo(persona.equipoId)}`
    : puesto.nombre;
  // Última línea: el horario y, si el día es hoy, la etiqueta "En turno" o "Terminó"
  const pie = document.createElement("span");
  pie.className = "tarjeta-hoy__pie";
  const hora = document.createElement("span");
  hora.className = "tarjeta-hoy__hora";
  hora.textContent = horario;
  pie.append(hora);

  const estados = { ahora: "En turno", termino: "Terminó" };
  if (estados[momento]) {
    const etiqueta = document.createElement("span");
    etiqueta.className = `tarjeta-hoy__estado tarjeta-hoy__estado--${momento}`;
    etiqueta.textContent = estados[momento];
    pie.append(etiqueta);
  }

  texto.append(nombre, nombrePuesto, pie);
  boton.append(crearAvatar(persona), texto);

  boton.title = `${quien} · ${puesto.nombre} · ${horario}`;
  boton.setAttribute(
    "aria-label",
    `Ver turno de ${quien}: ${puesto.nombre}, de ${formatearHora(asignacion.horaInicio)} a ${formatearHora(asignacion.horaFin)}` +
      (estados[momento] ? `. ${estados[momento]}` : "")
  );
  return boton;
}

/** Lista de puestos sin cubrir, agrupados por zona */
function renderizarSinCubrir(sinCubrir) {
  elementos.tableroSinCubrirCantidad.textContent = sinCubrir.length;

  if (sinCubrir.length === 0) {
    const ok = document.createElement("li");
    ok.className = "tablero__ok";
    ok.textContent = "Todos los puestos están cubiertos.";
    elementos.tableroSinCubrir.replaceChildren(ok);
    return;
  }

  elementos.tableroSinCubrir.replaceChildren(
    ...sinCubrir.map((puesto) => {
      const item = document.createElement("li");
      item.className = "puesto-libre";
      const nombre = document.createElement("strong");
      nombre.textContent = puesto.nombre;
      item.append(nombre);
      // La zona, salvo que se llame igual que el puesto (p. ej. "Hidrolavado")
      const zona = estado.zonas.find((z) => z.id === puesto.zonaId);
      if (zona.nombre !== puesto.nombre) {
        const textoZona = document.createElement("span");
        textoZona.className = "puesto-libre__zona";
        textoZona.textContent = nombreZona(zona.id);
        item.append(textoZona);
      }
      return item;
    })
  );
}

/** Quién no trabaja aquí: ausencias (con su tipo), descansos, sin programar y prestados a otro equipo */
function renderizarNoTrabajan({ ausencias, descansos, sinProgramar, enOtroEquipo }) {
  const grupos = [
    ["Ausencias", ausencias, ({ asignacion }) => nombreTipoAusencia(asignacion.tipoAusencia), "ausencia"],
    ["Descansos", descansos, () => "Descanso", "descanso"],
    ["Sin programar", sinProgramar, () => "Sin asignar", "vacio"],
    ["En otro equipo", enOtroEquipo, ({ asignacion }) => nombreEquipo(asignacion.equipoId), "externo"],
  ];

  const bloques = grupos
    .filter(([, lista]) => lista.length > 0)
    .map(([titulo, lista, detalleDe, variante]) => {
      const grupo = document.createElement("div");
      grupo.className = "no-trabajan__grupo";
      const subtitulo = document.createElement("h4");
      subtitulo.className = "no-trabajan__titulo";
      subtitulo.textContent = `${titulo} (${lista.length})`;

      const ul = document.createElement("ul");
      ul.className = "no-trabajan__lista";
      for (const item of lista) {
        const li = document.createElement("li");
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = `persona-dia persona-dia--${variante}`;
        boton.dataset.personaId = item.persona.id;
        boton.dataset.fecha = aFechaISO(estado.diaTablero);

        const nombre = document.createElement("span");
        nombre.className = "persona-dia__nombre";
        nombre.textContent = item.persona.nombre;
        const detalle = document.createElement("span");
        detalle.className = "persona-dia__detalle";
        detalle.textContent = detalleDe(item);
        boton.append(nombre, detalle);
        boton.setAttribute("aria-label", `Editar el día de ${item.persona.nombre}: ${detalle.textContent}`);

        li.append(boton);
        ul.append(li);
      }

      grupo.append(subtitulo, ul);
      return grupo;
    });

  if (bloques.length === 0) {
    const todos = document.createElement("p");
    todos.className = "tablero__ok";
    todos.textContent = "Todo el equipo trabaja este día.";
    bloques.push(todos);
  }
  elementos.tableroNoTrabajan.replaceChildren(...bloques);
}
