/**
 * Convierte una hora "HH:MM" en minutos desde la medianoche.
 * Ejemplo: "06:30" -> 390
 */
function aMinutos(hora) {
    const [horas, minutos] = hora.split(":").map(Number);
    return horas * 60 + minutos;
}

/**
 * Lo contrario de aMinutos: convierte minutos desde la medianoche en "HH:MM".
 * Ejemplo: 390 -> "06:30"
 */
function aHora(minutos) {
    const horas = String(Math.floor(minutos / 60)).padStart(2, "0");
    const resto = String(minutos % 60).padStart(2, "0");
    return `${horas}:${resto}`;
}

/**
 * Hora en formato de 12 horas, SOLO para mostrar en pantalla.
 * Por dentro se sigue guardando "HH:MM" de 24 horas (se puede ordenar y comparar).
 * Ejemplos: "06:00" -> "6:00 a.m."   "14:30" -> "2:30 p.m."   "12:00" -> "12:00 p.m."
 */
function formatearHora(hora) {
    const minutos = aMinutos(hora);
    const horas24 = Math.floor(minutos / 60);
    const horas12 = horas24 % 12 || 12; // 0 -> 12 (medianoche) y 12 -> 12 (mediodía)
    const sufijo = horas24 < 12 ? "a.m." : "p.m.";
    // " " es un espacio que no se parte: "2:30" y "p.m." siempre quedan en la misma línea
    return `${horas12}:${String(minutos % 60).padStart(2, "0")} ${sufijo}`;
}

/** Un horario completo en 12 horas: ("06:00", "14:30") -> "6:00 a.m.–2:30 p.m." */
function formatearHorario(horaInicio, horaFin) {
    return `${formatearHora(horaInicio)}–${formatearHora(horaFin)}`;
}

/** Salida = entrada + horas de trabajo + almuerzo. Ejemplo: calcularSalida("06:00", 9) -> "15:30" */
function calcularSalida(entrada, horas) {
    return aHora(aMinutos(entrada) + horas * 60 + CONFIG.MINUTOS_ALMUERZO);
}

/**
 * Calcula las horas trabajadas de un turno, descontando el almuerzo.
 * Ejemplo: calcularHoras("06:00", "14:30") -> 8
 */
function calcularHoras(horaInicio, horaFin) {
    // Las horas tienen que venir como "HH:MM" (00:00 a 23:59); si no, las cuentas darían cualquier cosa
    const horaValida = (hora) => /^([01]\d|2[0-3]):[0-5]\d$/.test(hora ?? "");
    if (!horaValida(horaInicio) || !horaValida(horaFin)) {
        throw new Error("El horario del turno no es válido: usa horas como 06:00 o 14:30.");
    }

    const inicio = aMinutos(horaInicio);
    const fin = aMinutos(horaFin);
    const duracion = fin - inicio;

    // Si la resta da 0 o negativa, el fin no va después del inicio (p. ej. 22:00 - 06:00)
    if (duracion <= 0) {
        throw new Error(
            `Horario inválido (${formatearHorario(horaInicio, horaFin)}): la hora de fin debe ser después de la hora de inicio. Los turnos que pasan la medianoche no se permiten.`
        );
    }

    if (duracion <= CONFIG.MINUTOS_ALMUERZO) {
        throw new Error(
            `Horario inválido (${formatearHorario(horaInicio, horaFin)}): el turno debe durar más de ${CONFIG.MINUTOS_ALMUERZO} minutos.`
        );
    }

    return (duracion - CONFIG.MINUTOS_ALMUERZO) / 60;
}

/**
 * Revisa que el turno esté dentro del horario de Comfama (CONFIG.HORA_APERTURA a HORA_CIERRE).
 * Devuelve un mensaje de error, o null si está bien.
 * Ejemplo: fueraDeHorario("05:30", "14:00") -> "Comfama abre a las 6:00 a.m.: ..."
 */
function fueraDeHorario(horaInicio, horaFin) {
    if (aMinutos(horaInicio) < aMinutos(CONFIG.HORA_APERTURA)) {
        return `Comfama abre a las ${formatearHora(CONFIG.HORA_APERTURA)}: el turno no puede empezar a las ${formatearHora(horaInicio)}`; // sin punto: ya termina en "a.m."
    }
    if (aMinutos(horaFin) > aMinutos(CONFIG.HORA_CIERRE)) {
        return `Comfama cierra a las ${formatearHora(CONFIG.HORA_CIERRE)}: el turno no puede terminar a las ${formatearHora(horaFin)}`;
    }
    return null;
}

/**
 * Revisa que el turno sea de 8 o 9 h de trabajo (CONFIG.HORAS_DIA_NORMAL / HORAS_DIA_LARGO).
 * Devuelve un mensaje de error, o null si está bien.
 * Ejemplo: duracionNoPermitida("09:30", "18:30") -> "El turno es de 8.5 h: ..."
 */
function duracionNoPermitida(horaInicio, horaFin) {
    const horas = calcularHoras(horaInicio, horaFin);
    const { HORAS_DIA_NORMAL: normal, HORAS_DIA_LARGO: largo, MINUTOS_ALMUERZO: almuerzo } = CONFIG;
    if (horas === normal || horas === largo) return null;
    return `El turno es de ${horas} h: debe ser de ${normal} o ${largo} h de trabajo (más ${almuerzo} min de almuerzo).`;
}

/** Nombres para mostrar de cada jornada */
const JORNADAS = Object.freeze({
    AM: "AM",
    DIA: "Día",
    PM: "PM",
});

/**
 * Jornada de un turno según su hora de inicio (ver CONFIG).
 * Ejemplo con la configuración actual: "06:00" -> "AM", "08:00" -> "DIA", "14:00" -> "PM"
 */
function obtenerJornada(horaInicio) {
    const inicio = aMinutos(horaInicio);
    if (inicio >= aMinutos(CONFIG.HORA_INICIO_PM)) return "PM";
    if (inicio >= aMinutos(CONFIG.HORA_INICIO_DIA)) return "DIA";
    return "AM";
}
