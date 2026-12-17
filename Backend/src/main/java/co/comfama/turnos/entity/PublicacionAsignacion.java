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
@Table(name = "publicacion_asignacion")
@Getter
@Setter
@NoArgsConstructor
public class PublicacionAsignacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "publicacion_id", nullable = false)
    private Publicacion publicacion;

    @Column(nullable = false)
    private Long colaboradorId;       // número suelto, SIN llave foránea

    @Column(nullable = false)
    private LocalDate fecha;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoDia tipo;

    private Long puestoId;            // número suelto, SIN llave foránea
    private LocalTime horaInicio;
    private LocalTime horaFin;

    @Enumerated(EnumType.STRING)
    @Column(length = 30)
    private TipoAusencia tipoAusencia;


    @Column(length = 80)
    private String nombreApoyo;
}