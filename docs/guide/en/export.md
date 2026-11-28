# Export

**Export G-code** (blue button, top right) writes the G-code for the chosen printer, nozzle and filament. FabWeave asks where to save it; the suggested name uses the project or model, the printer and the filament.

- **Bambu Lab printer**: the menu offers the **`.gcode.3mf` package** (G-code, checksum, thumbnail, duration and filament read by the printer's screen) or the G-code alone.
- **Other printers**: a `.gcode` file with the header the printer reads (duration, filament).

The G-code uses relative extrusion (`M83`); it starts with the profile's start template and ends with its end template. It contains the project, to reopen the print in FabWeave.

## When the export is refused

The button is greyed while a computation runs, and the export is refused if a message is **red**: part outside the build volume, nozzle hitting material already laid, script error, printer template to review… Nothing is written in that case.

## Measurements

The **Measurements** section gives the estimated time (moves with the profile's accelerations, without printer preparation or pauses), filament (length and mass), size, printed length, maximum flow reached, number of points and retractions, and, if any, blobs and pauses.

## View image

The image icon of the 3D view saves the view as it is (progress, cut, colours) as a PNG.

[← Projects and library](projects.md) · [Contents](README.md) · [Messages →](messages.md)
