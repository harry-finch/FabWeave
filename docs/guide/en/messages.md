# Messages

The engine explains everything unexpected it does; nothing is silently corrected. Messages are in the **Messages** section (right) and, for a parameter, below the parameter itself.

| Severity | Colour | Effect |
| --- | --- | --- |
| Error | red | Nothing is exported. |
| Warning | orange | Exported, but worth checking. |
| Information | grouped | Expected adaptation, counted (limited speed, ignored duplicate points…). |

## The most frequent

- **Outside the build volume**: the part leaves the plate or exceeds the maximum height; shrink or move it.
- **The nozzle hits the material** (nozzle guard): the path comes back down onto what is already printed; the moves involved are highlighted in the view. A graze is a warning.
- **Limited speed** (first layer, machine, filament flow, Z axis): information, the path is printed slower than requested.
- **Nozzle not recommended**: the mounted nozzle is not among the model's.
- **Overhang, long bridge, unusual width or height**: quality warnings, the print may fail at that spot.
- **Calibration model**: the model changes the profile's temperature or retraction, within fixed bounds.
- **Script error**: with its line and column in the `.weave` file (the Workshop underlines them).

The full list of codes is in the [format specification](../../WEAVE_FORMAT.md#5-messages-du-moteur) (French).

## If the engine stops

A banner says so: pending requests are cancelled and nothing was exported. **Restart the engine** reloads the model and profiles.

[← Export](export.md) · [Contents](README.md) · [Dressing a volume →](forms.md)
