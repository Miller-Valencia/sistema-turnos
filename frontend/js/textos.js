/**
 * Textos de las solicitudes, compartidos por la app del líder (index.html)
 * y la del trabajador (mi-horario.html): así las dos dicen lo mismo.
 */

const TEXTO_TIPO_SOLICITUD = Object.freeze({
  [TIPOS_SOLICITUD.CAMBIO_HORARIO]: "Cambio de horario",
  [TIPOS_SOLICITUD.DIA_LIBRE]: "Día libre",
  [TIPOS_SOLICITUD.INTERCAMBIO]: "Intercambio",
  [TIPOS_SOLICITUD.AUSENCIA]: "Ausencia o permiso",
});

const TEXTO_ESTADO_SOLICITUD = Object.freeze({
  [ESTADOS_SOLICITUD.ESPERA_COMPANERO]: "Esperando al compañero",
  [ESTADOS_SOLICITUD.PENDIENTE]: "Esperando al líder",
  [ESTADOS_SOLICITUD.APROBADA]: "Aprobada",
  [ESTADOS_SOLICITUD.RECHAZADA]: "Rechazada",
  [ESTADOS_SOLICITUD.CANCELADA]: "Cancelada",
});

const formatoFechaCorta = new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short" });

/** "2026-11-12" -> "jue, 12 nov" */
function fechaCorta(fechaISO) {
  return formatoFechaCorta.format(new Date(`${fechaISO}T00:00`));
}

/** Lo que tenía una persona un día, en palabras: "Poda zona norte, 6:00 a.m.–2:30 p.m." */
function textoAsignacion(resumen) {
  if (!resumen) return "nada programado";
  if (resumen.tipo === TIPOS_DIA.DESCANSO) return "descanso";
  if (resumen.tipo === TIPOS_DIA.AUSENCIA) return "ausencia";
  return `${resumen.puestoNombre}, ${formatearHorario(resumen.horaInicio, resumen.horaFin)}`;
}

/**
 * Las líneas que explican una solicitud.
 * "nombres": cómo llamar al que pide y al compañero (el trabajador ve "Tú" en vez de su nombre).
 */
function lineasSolicitud(solicitud, nombres = {}) {
  const yo = nombres.solicitante ?? solicitud.solicitanteNombre;
  const companero = nombres.companero ?? solicitud.companeroNombre;
  const antes = solicitud.antes[0]?.solicitante;
  // "tú tienes" / "Hernán tiene"
  const tiene = (nombre) => `${nombre} ${nombre === "tú" ? "tienes" : "tiene"}`;
  const sinCubrir = "El puesto quedaría sin cubrir.";

  switch (solicitud.tipo) {
    case TIPOS_SOLICITUD.CAMBIO_HORARIO:
      return [
        `${fechaCorta(solicitud.fecha)} · ${antes?.puestoNombre ?? ""}`,
        `De ${formatearHorario(antes.horaInicio, antes.horaFin)} a ${formatearHorario(solicitud.horaInicio, solicitud.horaFin)}`,
      ];
    case TIPOS_SOLICITUD.DIA_LIBRE:
      return [`${fechaCorta(solicitud.fecha)} · no trabajar ese día`, `Tenía: ${textoAsignacion(antes)}`, sinCubrir];
    case TIPOS_SOLICITUD.AUSENCIA:
      return [
        `${fechaCorta(solicitud.fecha)} · ${TIPOS_AUSENCIA.find((t) => t.id === solicitud.tipoAusencia)?.nombre ?? ""}`,
        ...(antes?.tipo === TIPOS_DIA.TURNO ? [`Tenía: ${textoAsignacion(antes)}`, sinCubrir] : []),
      ];
    default:
      // INTERCAMBIO: qué tiene cada uno cada día; al aprobar, se lo cambian
      return [
        ...solicitud.antes.map(
          (dia) => `${fechaCorta(dia.fecha)}: ${tiene(yo)} ${textoAsignacion(dia.solicitante)}; ${tiene(companero)} ${textoAsignacion(dia.companero)}`
        ),
        "Cada uno se queda con lo que tenía el otro.",
      ];
  }
}
