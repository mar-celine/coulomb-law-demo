// ----- The calculation, written in LaTeX -----

const tex = String.raw;      // lets us write LaTeX with single backslashes
// A q with a slash across its tail, in a sentence
const slashedQ = '<i class="q">q</i>';
// The same q in LaTeX, as \q. The slash is in style.css.
const macros = { "\\q": tex`{\htmlClass{q}{q}}` };
// How to write the units of charge, and the powers of ten of charges, fields
// and forces
const unitNames = {
  nC: { latex: tex`\text{nC}`, exponent: -9,
        fieldPower: "", forceExponent: -9 },
  μC: { latex: tex`\mu\text{C}`, exponent: -6,
        fieldPower: tex`{\times}10^{3}`, forceExponent: -3 },
};
const kNumber     = tex`${k / 1e9}\times 10^{9}`;
const inCoulombs  = (q) => tex`${q}\times 10^{${unitNames[unit].exponent}}`;
// In N/C
const fieldNumber = (E) => show(E) + unitNames[unit].fieldPower;
const withUnits   = (E) => fieldNumber(E) + tex`\ \text{N/C}`;
// "0" for the first charge, "1" for the second... or "net", "force" or "units"
let openTab = "0";
let shownSteps = "", shownDiagram = "";
let typesetLines = new Map();     // hidden lines that were typeset before
let waiting;                // the timer for the next update
let pause = 0;              // how long to wait before it, in milliseconds

// One step for each charge, one for the net field, one for the force on a test
// charge, and one for the units. With a single charge, its field and its
// components are the first two steps. Each step has a key, a name for its tab,
// a title and some lines of LaTeX. A title that changes while dragging also has
// its longest version, which is drawn invisibly so that the title always takes
// up the same height.
function calculationSteps() {
  const sources = chargesInPlay(), single = sources.length === 1;
  const message = (title) => [{ key: "net", title, lines: [] }];
  const name = probeName(), { Ex, Ey, E } = electricField(probe);
  if (!showField)
    return message(
      `The ${probe.q ? "field and the force are" : "field is"} hidden. ` +
      `Press "Show" in the probe view to see the calculation.`);
  if (sources.length === 0)
    return message("Put a charge in the play area to see how to find the " +
      `field at the ${name}.`);
  if (!Number.isFinite(E))
    return message(`The ${name} is on top of a charge. There r = 0, so the ` +
      `field is undefined.`);

  const parts = sources.map(charge => electricField(probe, [charge]));
  const steps = sources.flatMap((charge, index) => {
    const n = single ? "" : index + 1, q = Math.abs(charge.q);
    const positive = charge.q > 0;
    const dx = probe.x - charge.x, dy = probe.y - charge.y;
    const r = Math.hypot(dx, dy), part = parts[index];
    const cos = (Math.abs(dx) / r).toFixed(3);
    const sin = (Math.abs(dy) / r).toFixed(3);
    // Left and down are negative
    const signOf = (component) => component < -0.005 ? "-" : "+";
    const sentence = (direction) =>
      `Field from ${slashedQ}<sub>${n}</sub> = ${signed(charge.q)} ${unit}, ` +
      `${positive ? "away from" : "toward"} it: ${direction}`;
    const title = sentence(directionOf(part.Ex, part.Ey));
    const longest = sentence("right and down");
    const picture = similarTriangles(n, dx, dy, positive);
    const size = [
      tex`\Delta x_{${n}} = ${show(dx)}\ \text{m} \qquad \Delta y_{${n}}` +
        tex` = ${show(dy)}\ \text{m}`,
      tex`r_{${n}} = \sqrt{\Delta x_{${n}}^2 + \Delta y_{${n}}^2}` +
        tex` = \sqrt{(${show(dx)})^2 + (${show(dy)})^2} = ${show(r)}\ \text{m}`,
      tex`E_{${n}} = \frac{k\,|\q_{${n}}|}{r_{${n}}^2}` +
        tex` = \frac{(${kNumber})(${inCoulombs(q)})}{(${show(r)})^2}` +
        tex` = ${withUnits(part.E)}`,
    ];
    const components = [
      tex`\cos\theta_{${n}} = \frac{|\Delta x_{${n}}|}{r_{${n}}}` +
        tex` = \frac{${show(Math.abs(dx))}}{${show(r)}} = ${cos}`,
      tex`\sin\theta_{${n}} = \frac{|\Delta y_{${n}}|}{r_{${n}}}` +
        tex` = \frac{${show(Math.abs(dy))}}{${show(r)}} = ${sin}`,
      tex`E_{${n}x} = ${signOf(part.Ex)}E_{${n}}\cos\theta_{${n}}` +
        tex` = ${signOf(part.Ex)}(${fieldNumber(part.E)})(${cos})` +
        tex` = ${withUnits(part.Ex)}`,
      tex`E_{${n}y} = ${signOf(part.Ey)}E_{${n}}\sin\theta_{${n}}` +
        tex` = ${signOf(part.Ey)}(${fieldNumber(part.E)})(${sin})` +
        tex` = ${withUnits(part.Ey)}`,
    ];
    if (single) return [
      { key: "0", tab: "Field", title, longest,
        picture: similarTriangles(n, dx, dy, positive, false), lines: size },
      { key: "net", tab: "Comp<span>onents</span>",
        title: `Components of the field at the ${name}`, longest, picture,
        lines: components },
    ];
    const tab = `E<sub>${n}</sub><span> from ${slashedQ}<sub>${n}</sub></span>`;
    return { key: String(index), tab, title, longest, picture,
             lines: [...size, ...components] };
  });

  const { fieldPower } = unitNames[unit];
  // The power of ten that all terms share
  const timesPower = (terms) => fieldPower ? `[${terms}]${fieldPower}` : terms;
  const sum = (axis, total) => tex`E_${axis} = ` +
    parts.map((part, i) => tex`E_{${i + 1}${axis}}`).join(" + ") + " = " +
    timesPower(parts.map(part => `(${show(part["E" + axis])})`).join(" + ")) +
    " = " + withUnits(total);
  if (!single) steps.push({
    key: "net",
    tab: "Net",
    picture: vectorSum(parts),
    title: `Add the components to get the field at the ${name}`,
    lines: [
      sum("x", Ex),
      sum("y", Ey),
      tex`|\vec{E}| = \sqrt{E_x^2 + E_y^2}` +
        tex` = \sqrt{(${show(Ex)})^2 + (${show(Ey)})^2}\,${fieldPower}` +
        tex` = ${withUnits(E)}`,
      tex`\text{${E < 0.005
        ? "The fields cancel here."
        : `It points ${directionOf(Ex, Ey)}.`}}`,
    ],
  });
  if (probe.q) steps.push({
    key: "force",
    tab: "Force",
    title: `Multiply the field by the test charge: F = ${slashedQ}E`,
    picture: forcePicture({ Ex, Ey, E }, probe.q),
    lines: forceLines({ Ex, Ey, E }, probe.q),
  });
  steps.push({ key: "units", tab: "Units",
    title: "Check that the units work out",
    lines: unitLines(sources[0], single ? "" : 1, parts[0].E) });
  return steps;
}

// The same steps with only their units, and then the field of one charge with
// the units written in
function unitLines({ q, x, y }, n, E) {
  const { exponent, latex } = unitNames[unit];
  const r = Math.hypot(probe.x - x, probe.y - y);
  const kUnits = tex`\frac{\text{N}\cdot\text{m}^2}{\text{C}^2}`;
  return [
    tex`1\ ${latex} = 10^{${exponent}}\ \text{C} \qquad k` +
      tex` = ${kNumber}\ ${kUnits}`,
    tex`E = \dfrac{k\,|\q|}{r^2}: \quad \dfrac{\text{N}` +
      tex`\cdot\cancel{\text{m}^2}}{\text{C}^{\cancel{2}}}` +
      tex`\cdot\cancel{\text{C}}\cdot\dfrac{1}{\cancel{\text{m}^2}}` +
      tex` = \dfrac{\text{N}}{\text{C}}`,
    tex`\cos\theta = \dfrac{|\Delta x|}{r}: \quad` +
      tex` \dfrac{\cancel{\text{m}}}{\cancel{\text{m}}} = 1, \text{ no units}`,
    ...(probe.q ? [
      tex`F = |\q|E: \quad \cancel{\text{C}}` +
      tex`\cdot\dfrac{\text{N}}{\cancel{\text{C}}} = \text{N}`] : []),
    tex`\text{With the numbers for }\q_{${n}}\text{:}`,
    tex`E_{${n}} = \frac{\left(${kNumber}\ ${kUnits}\right)` +
      tex`(${inCoulombs(Math.abs(q))}\ \text{C})}{(${show(r)}\ \text{m})^2}` +
      tex` = ${withUnits(E)}`,
  ];
}

// The force on a test charge q in this field
function forceLines({ Ex, Ey, E }, q) {
  const size = Math.abs(q), positive = q > 0;
  const { latex, forceExponent } = unitNames[unit];
  const heading =
    tex`\textbf{${positive ? "Positive" : "Negative"} test charge, }` +
    tex` \q = ${signed(q)}\ ${latex}`;
  const newtons = tex`{\times}10^{${forceExponent}}\ \text{N}`;
  const direction = directionOf(q * Ex * 10, q * Ey * 10);
  const along = positive ? "along" : "opposite to";
  return [
    heading,
    tex`E = ${withUnits(E)} \qquad\allowbreak {E_x = ${fieldNumber(Ex)}}` +
      tex` \qquad\allowbreak {E_y = ${fieldNumber(Ey)}}`,
    tex`F = |\q|E = (${inCoulombs(size)})(${fieldNumber(E)})` +
      tex` = ${show(size * E, 3)}${newtons}`,
    tex`F_x = \q E_x = (${inCoulombs(q)})(${fieldNumber(Ex)})` +
      tex` = ${show(q * Ex, 3)}${newtons}`,
    tex`F_y = \q E_y = (${inCoulombs(q)})(${fieldNumber(Ey)})` +
      tex` = ${show(q * Ey, 3)}${newtons}`,
    E < 0.005
      ? tex`\text{There is no field here, so there is no force.}`
      : tex`\text{The force points ${direction},}` +
        tex`\allowbreak\text{ ${along} the field.}`,
  ];
}

// The direction in words, such as "right and up"
function directionOf(Ex, Ey) {
  const across = Ex > 0.005 ? "right" : Ex < -0.005 ? "left" : "";
  const along = Ey > 0.005 ? "up" : Ey < -0.005 ? "down" : "";
  return [across, along].filter(Boolean).join(" and ");
}

// Two right triangles with the same shape are drawn side by side in 300 by 118
// pixels. The height is always the same, so that the text below stays put.
const pictureHeight = 118;
const twoTriangles = (label, content) =>
  `<svg viewBox="0 0 300 ${pictureHeight}" role="img" ` +
  `aria-label="${label}">${content}</svg>`;

// How many pixels to draw for each unit, to fit a triangle with these sides
const fitTriangle = (across, up) =>
  Math.min(80 / Math.abs(across), 70 / Math.abs(up));

// Text with its middle at (x, y), and a letter with a subscript
const svgText   = (x, y, content) =>
  `<text x="${x}" y="${y + 5}" text-anchor="middle">${content}</text>`;
const svgSymbol = (letter, subscript) => subscript === "" ? letter
  : `${letter}<tspan dx="2" dy="4">${subscript}</tspan>`;

// The probe in these pictures: hollow, and black, red or blue like the real one
const probeDot = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="5" fill="#fff" ` +
  `stroke="${colorOf(probe.q)}" stroke-width="2"/>`;

// A triangle from its starting point to (w, h), with the right angle at (w, 0),
// and the names of its sides. Its long side is a black line for a position, or
// an arrow in color for a field or a force. In SVG, y points down.
function rightTriangle(middle, w, h, color, [long, across, up]) {
  const x = middle - w / 2, y = pictureHeight / 2 + h / 2;
  const length = Math.hypot(w, h), sx = sideOf(w), sy = sideOf(h);
  const arcEnd = arc({ x: 0, y: 0 }, w, h, 20).at(-1);
  const longSide = color === black
    ? `<path d="M${x} ${y}l${w} ${-h}" stroke="${black}" stroke-width="2.5"/>`
    : svgArrow(x, y, w, -h, color, 2.5);
  const side = longSide +
    svgText(x + w / 2 - 15 * h / length * sx * sy,
            y - h / 2 - 15 * Math.abs(w) / length * sy, long);
  if (!across) return side;
  const arcTo = `${sx * sy > 0 ? 0 : 1} ${x + arcEnd.x} ${y - arcEnd.y}`;
  return `<g fill="none" stroke="${black}">
      <path d="M${x} ${y}h${w}v${-h}" stroke-dasharray="5 4"/>
      <path d="M${x + 20 * sx} ${y}A20 20 0 0 ${arcTo}"/>
    </g>
    ${side}
    ${svgText(x + w / 2, y + 16 * sy, across)}
    ${svgText(x + w + 20 * sx, y - h / 2, up)}`;
}

// The right triangle from a charge to the probe, and the one made by the field
// and its components. They have the same shape, so they share θ, and its cosine
// and sine come from the distances. Without the components, the field is only
// an arrow.
function similarTriangles(n, dx, dy, positive, components = true) {
  const fit = fitTriangle(dx, dy), w = fit * dx, h = fit * dy;
  const center = pictureHeight / 2;
  // Toward a − charge is backwards
  const s = positive ? 1 : -1;
  const E = (axis) => svgSymbol("E", n + axis);
  return twoTriangles("The position triangle and the field", `
    ${rightTriangle(75, w, h, black,
      ["r", "Δx", "Δy"].map(name => svgSymbol(name, n)))}
    ${rightTriangle(225, s * w, s * h, green,
      components ? [E(""), E("x"), E("y")] : [E("")])}
    <circle cx="${75 - w / 2}" cy="${center + h / 2}" r="6"
      fill="${positive ? red : blue}"/>
    ${probeDot(75 + w / 2, center - h / 2)}`);
}

// The field at the test charge and the force on it, F = q E, each with its
// components. The force on a − charge is backwards.
function forcePicture({ Ex, Ey, E }, q) {
  const fit = fitTriangle(Ex, Ey), center = pictureHeight / 2;
  const picture = (letter, middle, sign, color) => {
    if (E < 0.005) return probeDot(middle, center);
    const w = sign * fit * Ex, h = sign * fit * Ey;
    return rightTriangle(middle, w, h, color,
      ["", "x", "y"].map(axis => svgSymbol(letter, axis))) +
      probeDot(middle - w / 2, center + h / 2);
  };
  return twoTriangles("The field at the test charge and the force on it",
    picture("E", 75, 1, green) + picture("F", 225, Math.sign(q), purple));
}

// An arrow from (x, y) that goes w to the right and h down, for a drawing in
// SVG
function svgArrow(x, y, w, h, color, thickness) {
  const length = Math.hypot(w, h);
  const size = Math.min(6 + 1.6 * thickness, 0.6 * length);
  const angle = Math.atan2(h, w);
  // No arrow, just a dot
  if (length < 1)
    return `<circle cx="${x}" cy="${y}" r="2.5" fill="${color}"/>`;
  const side = (turn) => `M${x + w} ${y + h}` +
    `l${-size * Math.cos(angle + turn)} ${-size * Math.sin(angle + turn)}`;
  return `<path d="M${x} ${y}l${w} ${h}${side(0.5)}${side(-0.5)}" ` +
    `fill="none" stroke="${color}" stroke-width="${thickness}"/>`;
}

// The fields of the charges drawn tip to tail, with the net field from the
// first tail to the last tip. Below are their x components and on the right
// their y components, also tip to tail, one per line.
function vectorSum(parts) {
  const sums = tipToTail(parts), xs = sums.map(sum => sum.Ex);
  const ys = sums.map(sum => sum.Ey), n = parts.length;
  const left = Math.min(...xs), top = Math.max(...ys);
  const wide = Math.max(...xs) - left, tall = top - Math.min(...ys);
  const fit = Math.min(200 / wide, 190 / tall);       // pixels per N/C
  const tips = sums.map(({ Ex, Ey }) => ({
    x: 160 + fit * (Ex - left - wide / 2),
    y: 135 + fit * (top - tall / 2 - Ey),
  }));
  // Where the components start
  const right = 305, bottom = 268;
  const guide = ({ x, y }, path) =>
    `<path d="M${x} ${y}${path}" stroke="#999" stroke-dasharray="1 4"/>`;

  // One arrow of the sum, its two components, and dotted lines that connect
  // them
  const arrow = (from, to, row, number, color, thickness) => {
    const w = to.x - from.x, h = to.y - from.y, rowY = bottom + 24 * row;
    const columnX = right + 32 * row;
    return guide(to, `V${rowY}`) + guide(to, `H${columnX}`) +
      svgArrow(from.x, from.y, w, h, color, thickness) +
      svgArrow(from.x, rowY, w, 0, color, thickness) +
      svgText(20, rowY, svgSymbol("E", number + "x")) +
      svgArrow(columnX, from.y, 0, h, color, thickness) +
      svgText(columnX, 12, svgSymbol("E", number + "y"));
  };
  // The last is the net field
  const arrows = parts.map((part, i) => [tips[i], tips[i + 1]]);
  arrows.push([tips[0], tips[n]]);
  const names = placeNames(arrows, -18);
  const width = right + 32 * n + 20, height = bottom + 24 * n + 14;
  return `<svg viewBox="0 0 ${width} ${height}" style="width: ${width}px"
      role="img"
      aria-label="The fields added tip to tail, and their components">
    ${arrow(...arrows[n], n, "", black, 5)}
    ${parts.map((part, i) =>
        arrow(...arrows[i], i, i + 1, green, 2.5)).join("")}
    ${names.map(({ x, y, index }) =>
        svgText(x, y, svgSymbol("E", index === n ? "" : index + 1))).join("")}
  </svg>`;
}

// Which of the steps is open. If its charge is gone, it is the net field.
function openIndex(steps) {
  const index = steps.findIndex(step => step.key === openTab);
  return index < 0 ? steps.findIndex(step => step.key === "net") : index;
}

// The diagram is quick to draw, so it doesn't wait for the LaTeX. It moves
// along with the probe.
function showDiagram() {
  const diagram = $("#diagram");
  if (!showCalculation || !diagram) return;
  const steps = calculationSteps();
  const { key, picture = "" } = steps[openIndex(steps)];
  if (key === diagram.dataset.key && picture !== shownDiagram)
    diagram.innerHTML = shownDiagram = picture;
}

// LaTeX is slower to draw than the rest. On a slow device, leave some time
// between updates, so that dragging stays smooth.
function updateSteps() {
  const start = performance.now();
  waiting = undefined;
  showSteps();
  pause = clamp(1.5 * (performance.now() - start), 30, 200);
}

// Show the open tab's step.
function showSteps() {
  if (!showCalculation) return;
  const steps = calculationSteps(), open = openIndex(steps);
  const text = JSON.stringify([steps, open]) + !!window.katex;
  if (text === shownSteps) return;                 // nothing has changed
  shownSteps = text;

  const tabs = steps.filter(step => step.tab).map((step, i) =>
    `<button role="tab" aria-selected="${i === open}" ` +
      `onclick="openStep('${step.key}')">${step.tab}</button>`).join("");
  const row = $("#tabs");
  if (row.innerHTML !== tabs) {
    row.innerHTML = tabs;
    fitTabs();
  }
  const typeset = (latex) => {
    if (!window.katex) return latex;
    return katex.renderToString(latex.replaceAll(/(\d),(\d)/g, "$1{,}$2"),
      { macros, trust: true, strict: false });
  };
  // All digits are equally wide, so with 0s it is often the same as before
  const typesetOnce = (latex) => {
    if (!window.katex) return latex;
    if (!typesetLines.has(latex)) typesetLines.set(latex, typeset(latex));
    return typesetLines.get(latex);
  };
  // A sum has room for minus signs, so that it doesn't wrap when one appears
  const line = (latex) => {
    const longest = /sqrt| \+ \(/.test(latex)
      ? latex.replaceAll(/\((?=\d)/g, "(-").replaceAll(/\d/g, "0") : "";
    const hidden = longest &&
      `<span class="longest" aria-hidden="true">${typesetOnce(longest)}</span>`;
    return `<div><span>${typeset(latex)}</span>${hidden}</div>`;
  };
  shownDiagram = steps[open].picture ?? "";
  const { title, longest = title, picture = "", lines } = steps[open];
  const note = "The numbers shown are rounded. " +
    "The demo keeps more digits while it calculates.";
  $("#steps").innerHTML = `<section>
      <h3><span>${title}</span>
        <span class="longest" aria-hidden="true">${longest}</span></h3>
      <div id="diagram" data-key="${steps[open].key}">${picture}</div>
      ${lines.map(line).join("")}
    </section>` + (tabs ? `<p>${note}</p>` : "");
}

// Open a tab. The net field stays open when charges are added or removed.
function openStep(key) {
  const different = (key) => key === "force" || key === "units" ||
    (key === "net" && chargesInPlay().length > 1);
  // The others share a layout
  if (different(key) || different(openTab)) $("#calculation").scrollTop = 0;
  openTab = key;
  draw();
  showSteps();
}

// Shorten "E1 from q1" to "E1" if the tabs don't all fit, and keep the open one
// in view.
function fitTabs() {
  const row = $("#tabs"), open = row.querySelector("[aria-selected=true]");
  row.classList.remove("short");
  row.classList.toggle("short", row.scrollWidth > row.clientWidth);
  if (open)
    row.scrollLeft = open.offsetLeft - row.offsetLeft +
      (open.offsetWidth - row.clientWidth) / 2;
}
