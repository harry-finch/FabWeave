# Preparation: nozzle, placement, adhesion

The **Bed** section prepares the print without touching the model.

## Placement

- **Position X, Y**: centre of the part on the plate (by default, the plate's centre).
- **Rotation** around Z.
- A part that leaves the plate, enters an excluded zone or exceeds the maximum height blocks the export.

## Copies

**Copies in X** and **Copies in Y** print a grid of copies, **one after the other** (part by part). The **spacing** between two copies must exceed the head's clearance radius, and the part must fit under the gantry: otherwise a message explains it and the export is refused.

## Adhesion

- **None**.
- **Brim**: loops around the first layer (width, gap to the part).
- **Raft**: layers under the part, which raise it (number of layers, Z gap to remove it, margin).

A model may recommend an adhesion: it is recalled below the choice.

[← Printers and filaments](machine.md) · [Contents](README.md) · [Projects and library →](projects.md)
