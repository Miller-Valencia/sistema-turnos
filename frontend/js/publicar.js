/**
 * Publicar la semana.
 * Mientras el líder no publica, la semana es un borrador que su equipo no ve.
 * Al publicar se guarda una COPIA: es lo que verá cada colaborador.
 * Si después se cambia algo, se avisa "N cambios sin publicar" hasta volver a publicar.
 */

/* (formatearMomento está en fechas.js: la usa también la página del trabajador) */

/** ¿Dos asignaciones dicen lo mismo? (mismo tipo, puesto, horas, tipo de ausencia y quién vino de apoyo) */
function mismaAsignacion(a, b) {
  return (
    a.tipo === b.tipo &&
    (a.puestoId ?? null) === (b.puestoId ?? null) &&
    (a.horaInicio ?? null) === (b.horaInicio ?? null) &&
    (a.horaFin ?? null) === (b.horaFin ?? null) &&
    (a.tipoAusencia ?? null) === (b.tipoAusencia ?? null) &&
    (a.nombreApoyo ?? null) === (b.nombreApoyo ?? null) // el equipo ve ese nombre: si cambia, es un cambio
  );
}

/**
 * Cuántos días cambiaron desde la última publicación:
 * los nuevos, los modificados y los que se quitaron.
 */
function cambiosSinPublicar() {
  const publicadas = new Map(
    (estado.publicacion?.asignaciones ?? []).map((a) => [claveAsignacion(a.personaId, a.fecha), a])
  );
  let cambios = 0;
  for (const actual of estado.asignaciones.values()) {
    if (esDeOtroEquipo(actual)) continue; // lo de otros equipos lo publica su líder
    const clave = claveAsignacion(actual.personaId, actual.fecha);
    const publicada = publicadas.get(clave);
    if (!publicada || !mismaAsignacion(actual, publicada)) cambios++;
    publicadas.delete(clave);
  }
  return cambios + publicadas.size; // lo que quedó en la copia y ya no está: se quitó
}

/** El aviso de estado y el botón, según si la semana está publicada y si tiene cambios */
function renderizarPublicacion() {
  const aviso = elementos.estadoPublicacion;
  const boton = elementos.botonPublicar;

  if (!estado.publicacion) {
    aviso.className = "publicacion publicacion--borrador";
    aviso.textContent = "Sin publicar: tu equipo todavía no la ve";
    boton.textContent = "Publicar semana";
    boton.disabled = false;
    return;
  }

  const cambios = cambiosSinPublicar();
  if (cambios === 0) {
    aviso.className = "publicacion publicacion--publicada";
    aviso.textContent = `Publicada el ${formatearMomento(estado.publicacion.publicadaEn)}`;
    boton.textContent = "Publicada";
    boton.disabled = true;
  } else {
    aviso.className = "publicacion publicacion--cambios";
    aviso.textContent = cambios === 1 ? "1 cambio sin publicar" : `${cambios} cambios sin publicar`;
    boton.textContent = "Publicar cambios";
    boton.disabled = false;
  }
}

/** "Publicar semana" / "Publicar cambios" */
async function publicarSemana() {
  const propias = [...estado.asignaciones.values()].filter((a) => !esDeOtroEquipo(a));
  // Si ya estaba publicada y se vació, SÍ se publica: así el equipo deja de ver los turnos viejos
  if (propias.length === 0 && !estado.publicacion) {
    await avisar({ titulo: "La semana está vacía", mensaje: "Programa la semana antes de publicarla." });
    return;
  }

  // Se avisa si hay reglas sin cumplir, pero el líder decide si publica igual
  const errores = validarSemana({
    asignaciones: [...estado.asignaciones.values()],
    dias: estado.dias,
    personal: estado.personal,
    puestos: estado.puestos,
  }).length;
  const yaPublicada = Boolean(estado.publicacion);
  const confirmado = await confirmar({
    titulo: yaPublicada ? "¿Publicar los cambios?" : "¿Publicar la semana?",
    mensaje:
      `${formatearRango(estado.dias[0], estado.dias[6])}\n` +
      (yaPublicada
        ? propias.length === 0
          ? "La semana quedó vacía: tu equipo dejará de ver los turnos que tenía publicados."
          : "Tu equipo verá la versión nueva de sus turnos."
        : "Tu equipo podrá ver sus turnos de esta semana.") +
      (errores > 0 ? `\n\nOjo: hay ${errores} regla(s) sin cumplir. Míralas en "Reglas de la semana".` : ""),
    aceptar: yaPublicada ? "Publicar cambios" : "Publicar",
  });
  if (!confirmado) return;

  try {
    await api.publicarSemana(estado.equipo.id, aFechaISO(estado.lunes), estado.usuario.id);
  } catch (error) {
    await avisar({ titulo: "No se pudo publicar", mensaje: error.message, tipo: "error" });
    return;
  }
  await renderizarCalendario();
}
