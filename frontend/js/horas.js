function aMinutos(hora){
    const [horas, minutos] = hora.split(":").map(Number);
    return horas * 60 + minutos; 
}

function calcularHoras(horaInicio, horaFin) {
    const inicio = aMinutos(horaInicio);
    const fin = aMinutos(horaFin);
    const duracion = fin - inicio;

    if(duracion <= CONFIG.MINUTOS_ALMUERZO){
        throw new Error(
            `Horario invalido (${horaInicio} - ${horaFin}): el turno debe de durar mas de ${CONFIG.MINUTOS_ALMUERZO} minutos.`
        )
    }

    return (duracion - CONFIG.MINUTOS_ALMUERZO) / 60;

}
