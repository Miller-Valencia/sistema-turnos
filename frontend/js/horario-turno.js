/**
 * Elegir el horario de un turno, igual en las dos páginas:
 *  - el formulario del líder (index.html)
 *  - "Cambiar mi horario" del trabajador (mi-horario.html)
 *
 * Arriba van los "horarios de siempre" del equipo (un toque llena la entrada y la salida).
 * Debajo, "Otro horario": entrada y salida libres (p. ej. 10 h u 8.5 h).
 * Lo de 8 o 9 h es la regla de siempre, pero solo se AVISA: no impide guardar.
 */

/* (calcularSalida está en horas.js: la usan también la api y el generador) */

/**
 * Dibuja los "horarios de siempre": AM, Día y PM, de 8 y de 9 h.
 * porJornada: { AM: { 8: { horaInicio, horaFin }, 9: {...} }, DIA: {...}, PM: {...} }
 * (son los horarios del equipo: cada líder los define en "Personal y puestos").
 */
function pintarHorariosRapidos(contenedor, porJornada) {
  const botones = [];
  for (const jornada of Object.keys(JORNADAS)) {
    for (const horas of [CONFIG.HORAS_DIA_NORMAL, CONFIG.HORAS_DIA_LARGO]) {
      const { horaInicio, horaFin } = porJornada[jornada][horas];
      const boton = document.createElement("button");
      boton.type = "button";
      boton.className = `horario-rapido horario-rapido--${jornada.toLowerCase()}`;
      boton.dataset.inicio = horaInicio;
      boton.dataset.fin = horaFin;
      boton.setAttribute("aria-pressed", "false");
      const titulo = document.createElement("strong");
      titulo.textContent = `${JORNADAS[jornada]} · ${horas} h`;
      const horario = document.createElement("span");
      horario.textContent = formatearHorario(horaInicio, horaFin);
      boton.append(titulo, horario);
      botones.push(boton);
    }
  }
  contenedor.replaceChildren(...botones);
}

/** Marca el botón que coincide con la entrada y la salida escritas (si alguno coincide) */
function marcarHorarioRapido(contenedor, entrada, salida) {
  for (const boton of contenedor.children) {
    boton.setAttribute("aria-pressed", String(boton.dataset.inicio === entrada && boton.dataset.fin === salida));
  }
}

/**
 * Pinta el resumen en un párrafo:
 *   neutro: falta la entrada o la salida
 *   rojo:   no se puede (la salida no va después de la entrada, o se sale del horario de Comfama)
 *   ámbar:  se puede, pero no es de 8 ni 9 h (queda como aviso en "Reglas de la semana")
 *   verde:  todo bien
 * Devuelve el problema que impide guardar (o null).
 */
function pintarResumenHorario(parrafo, entrada, salida) {
  if (!entrada || !salida) {
    parrafo.className = "horario-resumen";
    parrafo.textContent = "Toca un horario de siempre, o escribe la entrada y la salida.";
    return { problema: null };
  }

  let horas;
  try {
    horas = calcularHoras(entrada, salida);
  } catch (error) {
    parrafo.className = "horario-resumen horario-resumen--error";
    parrafo.textContent = error.message;
    return { problema: error.message };
  }

  const texto =
    `${horas} h de trabajo + ${CONFIG.MINUTOS_ALMUERZO} min de almuerzo · ` +
    `Jornada ${JORNADAS[obtenerJornada(entrada)]}`;
  const problema = fueraDeHorario(entrada, salida);
  if (problema) {
    parrafo.className = "horario-resumen horario-resumen--error";
    parrafo.textContent = `${texto}. ${problema}`;
    return { problema };
  }
  if (duracionNoPermitida(entrada, salida)) {
    parrafo.className = "horario-resumen horario-resumen--aviso";
    parrafo.textContent = `${texto}. No es de ${CONFIG.HORAS_DIA_NORMAL} ni ${CONFIG.HORAS_DIA_LARGO} h: se permite, pero quedará como aviso en las reglas de la semana.`;
    return { problema: null };
  }
  parrafo.className = "horario-resumen horario-resumen--ok";
  parrafo.textContent = texto;
  return { problema: null };
}
