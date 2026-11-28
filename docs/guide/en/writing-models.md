# Writing a model

A model is a `.weave` text file: a **TOML header** (description and parameters) then, after a `---` line, a **[Rhai](https://rhai.rs) script** that draws the nozzle path. The model describes geometry and intent (where the nozzle goes, which bead width and height, which speed); the printer and filament bring the physics (temperatures, flow, retraction, G-code).

## An example

```text
format = "fabweave.model"
version = 1

[meta]
name = { fr = "Tube", en = "Tube" }
category = { fr = "Essais", en = "Tests" }

[params.radius]
type = "float"
label = { fr = "Rayon", en = "Radius" }
unit = "mm"
default = 15
min = 5
max = 40
---
let path = new_path();
let wall = helix(0, 0, printer.first_layer_height, params.radius, params.radius, 0, 20, printer.layer_height, 90);
path.travel_to(wall);
path.print_points(wall, printer.nozzle_diameter * 1.5, printer.layer_height);
path
```

- Millimetres, degrees, seconds; the part is centred on (0, 0), Z up: FabWeave places it on the plate.
- `printer.nozzle_diameter`, `printer.layer_height`, `printer.first_layer_height` follow the mounted nozzle.
- The script ends with the path (`path`).

## Where to write it

- In FabWeave's **[Workshop](workshop.md)**, as code or nodes, with completion and underlined errors.
- In your own editor, in the watched **models folder** (see [Projects and library](projects.md)): each save recomputes.
- On the command line: `fabweave check model.weave` checks a model at its default values and at the bounds of its parameters.

## References

- [`.weave` format and script API](../../WEAVE_FORMAT.md) (French): header, parameter types, point functions, shapes, effects, fills, messages.
- [Having an AI write a model](../../PROMPT_MODELE_IA.md) (French, usable as is by an AI): give this text to the AI as instructions, then check the result with `fabweave check` or in the Workshop.
- [MCP server](../../MCP.md) (French): plug `fabweave mcp` into an assistant so it reads the catalogue, checks and exports by itself.

[← Workshop](workshop.md) · [Contents](README.md)
