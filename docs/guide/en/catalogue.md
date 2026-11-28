# Catalogue and parameters

## The catalogue

The catalogue sorts the bundled models by category (vases and lights, mechanics, home, grids, print challenges, calibration, patterns…). Search looks at the name, description, category and tags.

Below the bundled models:

- **My models**: the `.weave` files you opened (⌘O, or dropped into the window) and those saved from the Workshop. Reopening a file with the same name updates it (with "Undo" in the message). The bin removes it.
- **Models folder** (File › Choose the models folder…): the `.weave` files of a folder and its subfolders, reread on every change on disk. Handy to write a model in your usual editor.
- **Workshop**: the workshop draft (see [Workshop](workshop.md)).

An unreadable model stays listed, marked with a cross: its errors are shown with their line in the messages.

## The model sheet

Below the catalogue: the description, tags, **recommended nozzles** (orange if the mounted nozzle is not one of them), the author and the source (models taken from FullControl).

## Parameters

Each model declares its parameters: numbers (slider and field), integers, checkboxes, choice lists, **curves** (a silhouette to draw: drag a point, click the line to add one, double-click to remove one; "Gallery…" offers silhouettes) and **images** (an SVG or PNG drawing to engrave or cut out).

- Less common parameters are under **Advanced**.
- ↺ next to a parameter returns it to the model's value; the icon at the top of the section returns them all.
- Values are kept per model: going back to a model finds its settings again.
- An out-of-range value is refused with a message, never silently corrected.

When a computation takes more than a moment, it runs when the slider is released ("Computing on release" in the status bar).

[← Getting started](start.md) · [Contents](README.md) · [Printers and filaments →](machine.md)
