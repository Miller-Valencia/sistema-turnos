package co.comfama.turnos.entity;

import co.comfama.turnos.entity.enums.EstadoSolicitud;
import co.comfama.turnos.entity.enums.TipoAusencia;
import co.comfama.turnos.entity.enums.TipoSolicitud;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Entity
@Table(name = "solicitud")
@Getter
@Setter
@NoArgsConstructor
public class Solicitud {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipo_id", nullable = false)
    private Equipo equipo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoSolicitud tipo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EstadoSolicitud estado;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "solicitante_id", nullable = false)
    private Colaborador solicitante;

    @Column(nullable = false)
    private LocalDate fecha;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "companero_id")
    private Colaborador companero;    // solo en INTERCAMBIO

    private LocalDate fechaCompanero; // solo en INTERCAMBIO
    private LocalTime horaInicio;     // solo en CAMBIO_HORARIO
    private LocalTime horaFin;        // solo en CAMBIO_HORARIO

    @Enumerated(EnumType.STRING)
    @Column(length = 30)
    private TipoAusencia tipoAusencia; // solo en AUSENCIA

    @Column(length = 200)
    private String comentario;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String antes;             // la "foto" de cómo estaba el día al pedirlo

    @Column(nullable = false)
    private LocalDateTime creadaEn;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "respondida_por")
    private Usuario respondidaPor;
}
