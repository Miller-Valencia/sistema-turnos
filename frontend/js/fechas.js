const NOMBRES_DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/**
 * Devuelve el lunes de la semana de una fecha, a las 00:00.
 * Ejemplo: martes 3 nov 2026 -> lunes 2 nov 2026
 */
function obtenerLunes(fecha) {
  const lunes = new Date(fecha);
  const diasDesdeLunes = (lunes.getDay() + 6) % 7;
  lunes.setDate(lunes.getDate() - diasDesdeLunes);
  lunes.setHours(0, 0, 0, 0);
  return lunes;
}

/** Devuelve una fecha NUEVA sumando (o restando) días */
function sumarDias(fecha, cantidad) {
  const nueva = new Date(fecha);
  nueva.setDate(nueva.getDate() + cantidad);
  return nueva;
}

/** Devuelve las 7 fechas de la semana, de lunes a domingo */
function obtenerDiasSemana(lunes) {
  return NOMBRES_DIAS.map((_, indice) => sumarDias(lunes, indice));
}

/** "Lun 2", "Mar 3"... */
function formatearDia(fecha, indice) {
  return `${NOMBRES_DIAS[indice]} ${fecha.getDate()}`;
}

const formatoRango = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "2 a 8 de nov de 2026" */
function formatearRango(inicio, fin) {
  return formatoRango.formatRange(inicio, fin);
}

/**
 * Convierte una fecha en texto "AAAA-MM-DD" usando la hora LOCAL.
 * Este formato se puede ordenar y comparar como texto.
 */
function aFechaISO(fecha) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
}

const formatoFechaLarga = new Intl.DateTimeFormat("es-CO", {
  weekday: "long",
  day: "numeric",
  month: "long"
})

function formatearFechaLarga(fecha){
  return formatoFechaLarga.format(fecha)
}

const formatoMomento = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** Un momento guardado como texto ISO, para mostrar: "10 nov, 3:20 p. m." (p. ej. cuándo se publicó) */
function formatearMomento(textoISO) {
  return formatoMomento.format(new Date(textoISO));
}