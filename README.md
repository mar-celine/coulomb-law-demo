# Coulomb's law demo

An interactive electric field demo for algebra-based physics. Place charges on a
triangle or a square, measure the field with a probe, and follow the calculation
step by step. It works with touch or a mouse, on phones, tablets and computers.

![Two charges on a triangle, with the field arrows, a close view of the probe,
and the calculation](screenshot.png)

**[Open the demo](https://mar-celine.github.io/coulomb-law-demo/)**

## Run it yourself

Download the folder and open `index.html` in a browser. There is nothing to
install or build. It needs an internet connection for the lettering and the
typeset equations, which come from Google Fonts and jsDelivr.

## Things to do

- Tap a picture at the top left for a ready-made setup, or drag charges and
  shapes into the play area.
- Drag the probe to measure the field, or pick a test charge to see the force on
  it.
- Press **Field lines** to see the lines in space, and drag an empty spot to
  turn the page.
- Press **Edit** to change the side lengths of a shape.
- Put like charges on the same spot to combine them, and double-tap to pop one
  off.
- On a phone held upright, drag the handle under the play area up to see more of
  the calculation.
- Open the menu to type exact charges and coordinates, switch between nC and μC,
  or copy a link to your setup.

## Where to find things in the code

| File | What it does |
|---|---|
| [`physics.js`](physics.js) | Coulomb's law. Start here. |
| [`fieldlines.js`](fieldlines.js) | Field lines, and how many each charge has |
| [`calculation.js`](calculation.js) | The steps and diagrams on the right |
| [`layout.js`](layout.js) | Setups, shapes, and where everything is placed |
| [`drawing.js`](drawing.js) | Everything drawn on the canvas |
| [`controls.js`](controls.js) | Dragging, buttons, the menu and links |
| [`index.html`](index.html), [`style.css`](style.css) | The page and styles |

## What the pictures mean

- An arrow's tail is at the point where the field is measured, and its length is
  proportional to the field there. Arrows that would run into a charge are left
  out.
- Field lines are traced in three dimensions, where the field of a point charge
  falls off as 1/r².
- Every charge has the same number of lines per nC (or per μC). It is 12 unless
  you change it in the menu. When the total charge isn't zero, the lines are
  traced from the charges of the sign with more charge.
- For a charge on its own, like charges, or an equal + and −, a charge with 4,
  8, 12 or 20 lines has them through the corners of a regular solid. In other
  setups the lines are spread evenly, and a few are turned so that the right
  number end on every charge, as Gauss's law requires.
- A test charge feels a force but doesn't change the field.

## Credits

Made by [Marceline Bonilla](https://github.com/mar-celine). Equations are
typeset with [KaTeX](https://katex.org). The lettering is [Architects
Daughter](https://fonts.google.com/specimen/Architects+Daughter).

## License

[MIT](LICENSE). You are free to use and change the demo, as long as you keep the
copyright notice.
