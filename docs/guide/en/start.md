# Getting started

## The screen

- **Left**: the model (catalogue, description, recommended nozzles) and its **parameters**.
- **Centre**: the **3D view** of the nozzle path, recomputed on every change.
- **Right**: the **machine** (printer, nozzle, filament), the **bed** (placement, copies, adhesion), the **measurements** and the engine's **messages**.
- **Top**: the **File** menu, the project name, the **Workshop**, units (mm or inches), language, theme, help (`?`) and the **Export G-code** button.
- **Bottom**: the engine status and the duration of the last computation.

## Printing a first model

1. Open the **catalogue** (top of the left panel) and pick a model, for example the *Ripple vase*.
2. Set its **parameters**: the path is recomputed at once. ↺ returns a value to the model's.
3. Choose the **printer** and the **filament**, and the mounted **nozzle**.
4. Read the **messages**: an error (red) blocks the export, a warning (orange) deserves a look.
5. **Export G-code**, copy it to the printer's card (or send it with your usual software) and print.

## The 3D view

- Rotate: drag; pan: right-click or Shift + drag; zoom: wheel; **F**: fit.
- The colour menu shows height, print order, move type, achieved speed, flow, bead width and height, or fan.
- The playback bar makes the nozzle run through the print; the vertical slider cuts the view in Z.
- Hovering a bead shows its move: requested and achieved speed, applied limit, flow.
- The image icon saves the view as a PNG.

## Shortcuts

| Key | Action |
| --- | --- |
| `?` | Help |
| `F` | Fit the view |
| `⌘O` / `Ctrl+O` | Open a project, a FabWeave G-code, a model, a volume or a profile |
| `⌘S` / `Ctrl+S` | Save the project |
| `⇧⌘S` | Save the project elsewhere |
| `⌘Z` / `⇧⌘Z` | Undo / redo |

[← Install](install.md) · [Contents](README.md) · [Catalogue and parameters →](catalogue.md)
