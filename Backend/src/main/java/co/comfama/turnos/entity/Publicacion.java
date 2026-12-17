package co.comfama.turnos.entity;


import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Entity
@Table(
        name = "publicacion",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_publicacion_equipo_lunes",
                columnNames = {"equipo_id", "lunes"}
        )
)
@Getter
@Setter
@NoArgsConstructor
public class Publicacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipo_id", nullable = false)
    private Equipo equipo;

    @Column(nullable = false)
    private LocalDate lunes;

    @Column(nullable = false)
    private LocalDateTime publicadaEn;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "publicada_por", nullable = false)
    private Usuario publicadoPor;

}
