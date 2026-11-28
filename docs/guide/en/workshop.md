# Workshop: code and nodes

The **Workshop** (button at the top) replaces the model panel with an editor. What you write is a **draft**, computed on every change, shown in the view and kept on the computer. The catalogue lists it under "Workshop".

## Starting from something

- **Start from a model…**: copies a catalogue model into the draft. A model written by the node editor reopens as nodes; the others as code.
- The **New graph** icon starts again from the starter vase in nodes.

## Node editor

A graph of nodes linked by wires, which writes the `.weave` for you.

- **Add a node**: palette by category (inputs and parameters, machine, math, logic, points, transforms, shapes, fills, actions).
- Drag a node by its title; drag the background to move around; wheel to zoom; the fit icon shows the whole graph.
- **Connect**: drag from an output (right of a node) to an input (left); only compatible inputs light up. Clicking a wire removes it. An unconnected input keeps the value typed in the node.
- **Actions** (print, travel, speed, fan, note, pause, loop, condition) chain through their blue "next" wires, starting from **Start**.
- A **loop** (Repeat) or a **modulation** gives values (`i`, `t`, `x`, `y`, `z`) usable only inside it.
- **Parameters** (slider, integer, checkbox, choice, curve, image) become the model's sliders, adjustable below the editor.

An incomplete graph is not computed: the message says what to connect, and the node involved has a red border.

## Code editor

The full `.weave`: TOML header then Rhai script (see [Writing a model](writing-models.md)).

- Completion (`Ctrl+Space` or while typing): API functions, `printer` variables, declared parameters (`params.`).
- The engine's errors and warnings are underlined at their line; the computation resumes as soon as they are fixed.
- Editing by hand code written by the nodes **detaches** the graph: a banner says so, and **Rewrite the code from the graph** returns to the graph (losing the hand edits).

## Keeping the result

- **Save** adds the draft to **My models** (same name: update).
- The download icon **exports the `.weave`**.

[← Dressing a volume](forms.md) · [Contents](README.md) · [Writing a model →](writing-models.md)
