/**
 * Botón "Generar semana siguiente": arma el borrador con generador.js,
 * lo muestra para revisarlo y lo guarda si se confirma.
 */

/* GENERAR SEMANA SIGUIENTE*/

/** Arma el borrador de la semana siguiente y lo muestra para revisarlo (todavía no guarda) */
async function prepararSemanaSiguiente() {
  const base = [...estado.asignaciones.values()];
  if (base.length === 0) {
    await avisar({
      titulo: "Esta semana está vacía",
      mensaje: "Primero programa esta semana: el generador la usa como base para armar la siguiente.",
    });
    return;
  }

  const lunesNuevo = sumarDias(estado.lunes, 7);
  const diasNuevos = obtenerDiasSemana(lunesNuevo);
  // Lo que ya esté en la semana siguiente (p. ej. una ausencia anotada) se respeta
  const equipoId = estado.equipo.id;
  const existentes = await api.listarAsignaciones(equipoId, aFechaISO(diasNuevos[0]), aFechaISO(diasNuevos[6]));

  const generado = generarSemana({
    base,
    diasBase: estado.dias,
    diasNuevos,
    existentes,
    personal: estado.personal,
    puestos: estado.puestos,
    horariosEquipo: estado.equipo.horarios, // si una jornada no tuvo turnos, los del equipo
  });
  const { avisos, horarios } = generado;
  // Cada asignación nueva queda guardada como del equipo que la generó
  const asignaciones = generado.asignaciones.map((asignacion) => ({ ...asignacion, equipoId }));
  estado.borrador = { asignaciones, lunes: lunesNuevo };

  // Horarios que usó (salen de la semana anterior): uno por jornada, de 8 y de 9 h
  const { HORAS_DIA_NORMAL: NORMAL, HORAS_DIA_LARGO: LARGO } = CONFIG;
  elementos.generarHorarios.replaceChildren(
    ...Object.entries(horarios).map(([jornada, porHoras]) => {
      const item = document.createElement("li");
      item.className = `horarios-usados__item horarios-usados__item--${jornada.toLowerCase()}`;
      const titulo = document.createElement("strong");
      titulo.textContent = JORNADAS[jornada];
      item.append(titulo);
      for (const horas of [NORMAL, LARGO]) {
        const linea = document.createElement("span");
        linea.textContent = `${horas} h: ${formatearHorario(porHoras[horas].horaInicio, porHoras[horas].horaFin)}`;
        item.append(linea);
      }
      return item;
    })
  );

  // Totales
  const turnos = asignaciones.filter((a) => a.tipo === TIPOS_DIA.TURNO);
  const datos = [
    [turnos.length, "turnos"],
    [asignaciones.length - turnos.length, "descansos"],
    [turnos.reduce((total, t) => total + horasDe(t), 0), "horas"],
  ];
  if (existentes.length > 0) datos.push([existentes.length, "ya existían y se respetan"]);
  elementos.generarTotales.replaceChildren(
    ...datos.map(([numero, texto]) => {
      const item = document.createElement("li");
      item.className = "contadores__item";
      const fuerte = document.createElement("strong");
      fuerte.textContent = numero;
      item.append(fuerte, ` ${texto}`);
      return item;
    })
  );

  // Avisos: primero los errores (reglas que no se cumplen)
  const ordenados = [...avisos].sort((a, b) => (a.nivel === "error" ? 0 : 1) - (b.nivel === "error" ? 0 : 1));
  const errores = avisos.filter((a) => a.nivel === "error").length;
  elementos.generarAvisosTitulo.textContent =
    errores > 0 ? `${errores} regla(s) sin cumplir: revísalas después de guardar` : "Revisión de reglas";

  const items = ordenados.map((aviso) => {
    const item = document.createElement("li");
    item.className = aviso.nivel === "error" ? "aviso aviso--error" : "aviso";
    item.textContent = aviso.texto;
    return item;
  });
  if (errores === 0) {
    const ok = document.createElement("li");
    ok.className = "aviso aviso--ok";
    ok.textContent = `Todo en orden: ${CONFIG.DIAS_DESCANSO_SEMANA} descansos por persona, nadie pasa de ${CONFIG.META_HORAS_SEMANA} h y todos los puestos cubiertos.`;
    items.unshift(ok);
  }
  elementos.generarAvisos.replaceChildren(...items);

  elementos.generarSubtitulo.textContent =
    `${formatearRango(diasNuevos[0], diasNuevos[6])} · Nada se guarda hasta que presiones "Guardar".`;
  elementos.botonGenerarGuardar.disabled = asignaciones.length === 0;
  elementos.dialogoGenerar.showModal();
}

/** Guarda el borrador y muestra la semana nueva para que la ajustes a mano si hace falta */
async function guardarBorrador() {
  const { asignaciones, lunes } = estado.borrador;
  elementos.botonGenerarGuardar.disabled = true; // evita guardar dos veces con doble clic

  try {
    // Todo o nada: si una asignación falla, la semana no queda a medias (ver api.guardarAsignaciones)
    await api.guardarAsignaciones(asignaciones);
  } catch (error) {
    await avisar({ titulo: "No se pudo guardar la semana", mensaje: error.message, tipo: "error" });
    elementos.botonGenerarGuardar.disabled = false;
    return;
  }

  elementos.dialogoGenerar.close();
  estado.lunes = lunes;
  await renderizarCalendario();
}
