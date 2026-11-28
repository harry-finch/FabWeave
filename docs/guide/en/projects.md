# Projects and library

## The project

A project keeps everything needed to redo a print: the model (its text), the parameter values, the printer and filament (their profiles), the nozzle, the plate preparation and, for a pattern, the dressed form.

- **File › Save** (`⌘S`): a `.fabweave.json` file. The first time, FabWeave asks where; then it saves to the same place. **Save as…** (`⇧⌘S`) chooses another place.
- **File › Open…** (`⌘O`) reopens a project. A **G-code exported by FabWeave** also contains its project: opening it brings back the exact print settings.
- **File › Recent** lists the last projects opened.
- **File › New** starts from an empty project; "Undo" in the message goes back.
- The project name (at the top) is used in the names of exported files.

## The computer's library

"My models" and your profiles are kept on this computer. **File › Export my library** gathers them in one file, to keep or to reopen elsewhere with **Import a library…** (or by dropping it into the window); what already exists is not duplicated.

If the computer's storage is full or forbidden, a banner says so: export the library so as to lose nothing. Damaged data is never erased: it is set aside and reported.

## The models folder

**File › Choose the models folder…** adds the `.weave` files of a folder to the catalogue, reread on every save on disk. **Stop watching this folder** removes it.

[← Preparation](plate.md) · [Contents](README.md) · [Export →](export.md)
