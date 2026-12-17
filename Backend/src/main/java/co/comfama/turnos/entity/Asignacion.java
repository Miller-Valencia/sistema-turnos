package co.comfama.turnos.entity;


import co.comfama.turnos.entity.enums.TipoAusencia;
import co.comfama.turnos.entity.enums.TipoDia;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(
        name = "asignacion",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_asignacion_colaboracion_fecha",
                columnNames = {"colaborardor_id", "fecha"}
        )
)
@Getter
@Setter
@NoArgsConstructor
public class Asignacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY,optional = false)
    @JoinColumn(name = "colaborador_id", nullable = false)
    private Colaborador colaborador;

    @Column(nullable = false)
    private LocalDate fecha;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipo_id", nullable = false)
    private Equipo equipo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoDia tipo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "puesto_id")
    private Puesto puesto;

    private LocalTime horaInicio;
    private  LocalTime horaFin;

    @Enumerated(EnumType.STRING)
    @Column(length = 30)
    private TipoAusencia tipoAusencia;

    @Column(length = 80)
    private String nombreApoyo;
}
