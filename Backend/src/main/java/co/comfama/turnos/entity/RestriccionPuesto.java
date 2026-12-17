package co.comfama.turnos.entity;


import co.comfama.turnos.entity.enums.TipoRestriccion;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import javax.annotation.processing.Generated;

@Entity
@Table(
        name = "restriccion_puesto",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_restriccion_colaborador_puesto",
                columnNames = {"colaborador_id", "puesto_id"}
        )
)
@Getter
@Setter
@NoArgsConstructor
public class RestriccionPuesto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "colaborador_id", nullable = false)
    private Colaborador colaborador;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "puesto_id", nullable = false)
    private Puesto puesto;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private TipoRestriccion tipo;

}
