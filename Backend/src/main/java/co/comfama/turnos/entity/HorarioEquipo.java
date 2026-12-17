package co.comfama.turnos.entity;


import co.comfama.turnos.entity.enums.Jornada;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalTime;

@Entity
@Table(
        name = "horario_equipo",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_horario-equipo-jornada-horas",
                columnNames = {"equipo_dia", "jornada", "horas"}
        )
)
@Getter
@Setter
@NoArgsConstructor
public class HorarioEquipo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipo_id", nullable = false)
    private Equipo equipo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Jornada jornada;

    @Column(nullable = false)
    private Integer horas;

    @Column(nullable = false)
    private LocalTime horaEntrada;

}
