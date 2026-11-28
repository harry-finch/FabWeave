# Printers and filaments

## Bundled profiles

FabWeave ships printer profiles (Prusa MK4S and CORE One, Bambu Lab X1E, A1 and P1S, generic Marlin and Klipper) and filament profiles (PLA, PETG, etc.). A printer profile gives the plate, maximum height, kinematics, available nozzles, layer heights per nozzle and the start and end G-code templates; a filament profile gives temperatures, maximum volumetric flow, cooling and retraction.

## The mounted nozzle

Below the printer: the nozzle **diameter** (among the profile's, or "Other…" for a free diameter), **flow** (Standard or HF, high flow) and **Abrasive** (hardened steel nozzle, for filled filaments). Model widths and heights follow the diameter; the profile is not duplicated. The resulting layer heights and maximum flow are shown below.

## Your profiles

The **⋯** menu next to each list:

- **Copy and edit…**: a bundled profile is never modified; your settings form a new profile, kept on this computer.
- **Edit…**, **Duplicate…**, **Delete** (your profiles), **Export as TOML**.
- **Import a profile…**: FabWeave `.toml`, PrusaSlicer `.ini`, Bambu Studio or OrcaSlicer `.json` (you can also drop it into the window). Values taken from the file, those taken from the base profile and estimated ones are marked in the editor.

The editor checks the profile on every change: it cannot be saved with an error. A printer imported from a slicer must have its G-code templates **reviewed** ("I have read it" box) before the first export.

## Limits

The engine never exceeds the profile's limits: machine speed, filament volumetric flow (per nozzle), Z axis speed, first layer speed, maximum temperatures. A limited speed is **counted and reported** in the messages and visible when hovering a bead.

[← Catalogue and parameters](catalogue.md) · [Contents](README.md) · [Preparation →](plate.md)
