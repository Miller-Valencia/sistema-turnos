/**
 * Configuración general de la app.
 * API_URL vacío = modo demo (los datos salen de demo.js y personal.js).
 */
const CONFIG = Object.freeze({
    API_URL: "",
    MINUTOS_ALMUERZO: 30, // Se descuenta siempre en cada turno
    // Horario de Comfama: ningún turno puede empezar antes ni terminar después
    HORA_APERTURA: "06:00",
    HORA_CIERRE: "21:00",
    // Jornadas según la hora de inicio del turno:
    // antes de HORA_INICIO_DIA -> AM; desde HORA_INICIO_DIA -> Día; desde HORA_INICIO_PM -> PM
    HORA_INICIO_DIA: "08:00",
    HORA_INICIO_PM: "11:00", // 11:30 para que el PM de 9 h (11:30-21:00) cuente como PM
    // Jornada máxima semanal en Colombia desde el 15 de julio de 2026 (Ley 2101 de 2021)
    META_HORAS_SEMANA: 42,

    // Semana de trabajo: 2 días de 9 h + 3 días de 8 h = 42 h, y 2 días de descanso
    DIAS_DESCANSO_SEMANA: 2,
    HORAS_DIA_NORMAL: 8,
    HORAS_DIA_LARGO: 9,
    DIAS_LARGOS_SEMANA: 2,

    // Horarios de RESPALDO del generador, por jornada y por horas de trabajo (8 o 9).
    // El generador usa los horarios que la líder puso en la semana anterior;
    // estos solo se usan si una jornada no tuvo ningún turno esa semana.
    // Todos llevan 30 min de almuerzo y quedan dentro del horario de Comfama.
    HORARIOS_JORNADA: Object.freeze({
        AM: { 8: { horaInicio: "06:00", horaFin: "14:30" }, 9: { horaInicio: "06:00", horaFin: "15:30" } },
        DIA: { 8: { horaInicio: "08:00", horaFin: "16:30" }, 9: { horaInicio: "08:00", horaFin: "17:30" } },
        PM: { 8: { horaInicio: "12:30", horaFin: "21:00" }, 9: { horaInicio: "11:30", horaFin: "21:00" } },
    }),
});


