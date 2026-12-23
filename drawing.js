// ----- Drawing -----

const arrowSpacing = 0.2;    // meters between field arrows
// Meters of arrow per nN of force, or per mN with μC
const forceScale   = 1;
// Widths of the pen: for paper, for dashes and angles, for the rest
const thin = 0.01, medium = 0.015, thick = 0.025;
// Meters of arrow per N/C of field, or per 10³ N/C with μC
const arrowScale   = 0.01 / 3;
const black = "#000", red = "#d20000", blue = "#007aff", green = "#00a400";
const purple = "#9000c0", grey = "#bfbfbf";

// The probe moves in front of a picture of everything else, which has a canvas
// of its own. That picture is kept until something in it changes, so that
// moving the probe takes little work.
let backKey = "";
function draw() {
  const key = JSON.stringify([charges, shapes, unitCharge, linesPerCharge,
    probe.q, editing, showLines, showField, turn, tilt, edges()]);
  if (key !== backKey) {
    startPicture(back);
    drawBack();
  }
  backKey = key;
  startPicture(canvas);
  drawFront();
  showText();
  showDiagram();
  updatePanel();
  waiting ??= setTimeout(updateSteps, pause);
}

// Match a canvas to the screen and clear it. Then we can draw on it in meters,
// with y up and the origin at the center of the play area.
function startPicture(canvas) {
  // Two pixels per point look sharp, and more would only use up the battery.
  const { play, bar, width, height } = edges();
  const dots = scale * Math.min(2, window.devicePixelRatio);
  const across = Math.round(width * dots), down = Math.round(height * dots);
  if (canvas.width !== across || canvas.height !== down)
    Object.assign(canvas, { width: across, height: down });
  ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, across, down);
  ctx.setTransform(dots, 0, 0, -dots, play[2] / 2 * dots,
    (bar + play[3] / 2) * dots);
}

// The top bar, and everything in the play area except the probe
function drawBack() {
  const { play, bar, slot, width, shrink } = edges();
  const right = play[2] / 2, top = play[3] / 2;
  // Ruled paper in the bar
  for (let y = top + 0.35; y < top + bar; y += 0.35)
    drawLine(-right, y, width - right, y, grey, thin);

  // The field stays in the play area
  clipTo(-right, -top, 2 * right, 2 * top);
  ctx.scale(shrink, shrink);
  if (!showLines) drawPaper();
  if (showLines) drawSpace();
  else if (showField) drawVectors();
  // Otherwise they are drawn already
  if (!showLines) {
    shapes.filter(inPlay).forEach(shape => drawShape(shape, p => p));
    charges.filter(inPlay).forEach(charge =>
      drawCharge(charge, { ...charge, size: 1 }));
  }
  ctx.restore();

  drawLine(-right, top, width - right, top, black);        // edge of the bar

  // Half the width of a box in the bar
  const half = Math.min(0.27, 0.44 * slot);
  // The size of a charge or a probe in the bar
  const barSize = Math.min(1, slot / 0.45);
  for (const { shape, x, y } of shapeBoxes()) {
    drawBox(x, y, half);
    if (!shapes.includes(shape))
      drawPath(shape.start.map(placeInBox(shape.start, x, y, 0.6 * half)),
        black, thick, true);
  }
  const edit = barSpot(3, 2);
  drawBox(edit.x, edit.y, half, editing ? black : "white");
  drawText("Edit", edit.x, edit.y, editing ? "white" : black,
    half < 0.23 ? 13 : 16);
  for (const { preset, x, y } of presetBoxes()) {
    drawBox(x, y, half);
    const points = preset.corners ?? preset.charges;
    const place = placeInBox(points, x, y, 0.5 * half);
    if (preset.corners)
      drawPath(preset.corners.map(place), black, medium, true);
    for (const c of preset.charges)
      drawCharge(c, { ...place(c), size: 1.5 * half });
  }
  for (const charge of kitCharges())
    drawCharge(charge, { ...charge, size: barSize });
  for (const { q, x, y } of probeBoxes()) {
    // A square around the one in use
    if (q === probe.q) drawBox(x, y, half);
    drawRingFor(q, { x, y, size: barSize });
  }
}

// The probe, the close view of it, and what is measured from it
function drawFront() {
  const { play, shrink } = edges(), right = play[2] / 2, top = play[3] / 2;
  clipTo(-right, -top, 2 * right, 2 * top);
  ctx.scale(shrink, shrink);
  drawProbe();
  ctx.restore();

  drawCloseView();
  ctx.save();
  ctx.scale(shrink, shrink);
  if (showCalculation) drawGeometry();

  // What is being dragged outside the play area
  const outside = (thing) => !inPlay(thing);
  shapes.filter(outside).forEach(shape => drawShape(shape, p => p));
  charges.filter(outside).forEach(charge =>
    drawCharge(charge, { ...charge, size: 1 }));
  ctx.restore();
}

// Show E at many evenly spaced points. Each arrow's tail is fixed at its point.
// Near a charge, leave out arrows so long that they could pass right through
// it. This makes an empty circle around each charge, about 0.26 m in radius for
// 1 nC and 0.39 m for 3 nC.
function drawVectors() {
  const { right, top } = edges(), sources = chargesInPlay();
  const columns = Math.floor(right / arrowSpacing);
  const rows = Math.floor(top / arrowSpacing);
  for (let i = -columns; i <= columns; i++)
    for (let j = -rows; j <= rows; j++) {
      const point = { x: i * arrowSpacing, y: j * arrowSpacing };
      const field = electricField(point, sources);
      const length = arrowScale * field.E;
      if (sources.every(c => length < distance(c, point) + radius))
        drawFieldArrow(point, field);
    }
}

// Draw a field vector starting at a point on the page. Its length is
// proportional to |E|.
function drawFieldArrow(point, { Ex, Ey }) {
  const length = arrowScale * Math.hypot(Ex, Ey);
  const width = Math.min(0.02, 0.008 + length / 10);
  const headSize = Math.min(0.08, 0.45 * length);
  if (length > 0)
    drawOnPage(point, arrowScale * Ex, arrowScale * Ey, green, width, headSize);
}

// Draw a vector on the page from a point, with these components in meters
function drawOnPage({ x, y }, across, up, color, width, headSize) {
  const tip = { x: x + across, y: y + up };
  drawVector(onScreen({ x, y }), onScreen(tip), color, width, headSize);
}

function drawVector(from, to, color, width, headSize) {
  drawPath([from, to, ...arrowhead(from, to, headSize)], color, width);
}

// From the tip of an arrow, back along one side of its head, and then around
// the other side
function arrowhead(from, to, size) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const back = (side) => ({
    x: to.x - size * Math.cos(angle + side),
    y: to.y - size * Math.sin(angle + side) });
  return [back(-0.5), to, back(0.5)];
}

// Draw the page and the field lines around it, starting with what is farthest
// from you. The lines are cut into short pieces, so that one line can pass in
// front of another.
function drawSpace() {
  const { right, top } = edges();
  ctx.fillStyle = "white";
  ctx.fillRect(-right, -top, 2 * right, 2 * top);

  const pieces = [];
  if (showField) updateLines();
  const { parts, arrowheads } =
    showField ? shownLines : { parts: [], arrowheads: [] };
  for (const part of parts) {
    const screen = part.map(onScreen);
    for (let i = 1; i < part.length; i++)
      pieces.push({ z: part[i].z, closer: screen[i].closer,
        draw: () => drawPiece(screen[i - 1], screen[i]) });
  }
  for (const point of arrowheads)
    pieces.push({ z: point.z, closer: onScreen(point).closer + 0.05,
      draw: () => drawLineArrowhead(point) });
  // Always draw the charges in front of the lines, so that they are easy to
  // see.
  for (const c of charges.filter(inPlay))
    pieces.push({ z: 0, closer: onScreen(c).closer + eye(),
      draw: () => drawCharge(c, onScreen(c)) });
  pieces.sort((a, b) => a.closer - b.closer);

  pieces.filter(p => p.z < 0).forEach(p => p.draw());      // below the page
  drawPage();
  shapes.filter(inPlay).forEach(shape => drawShape(shape, onScreen));
  // On the page and above it
  pieces.filter(p => p.z >= 0).forEach(p => p.draw());
}

// A see-through sheet of ruled paper
function drawPage() {
  const { right, top } = edges();
  const corners = [{ x: -right, y: -top }, { x: right, y: -top },
                   { x: right, y: top }, { x: -right, y: top }];
  drawPath(corners.map(onScreen), black, medium, true);
  ctx.fillStyle = "#fff9";
  ctx.fill();
  drawPaper();
}

function drawPaper() {
  const { right, top } = edges();
  for (let y = top - 0.35; y > -top; y -= 0.35)
    drawPath([{ x: -right, y }, { x: right, y }].map(onScreen), grey, thin);
}

// The field lines don't change when the page turns or the probe moves, so they
// are kept until a charge or the size of the play area changes.
let shownLines = { key: "" };
function updateLines() {
  const { right, top } = edges();
  const key = JSON.stringify([chargesInPlay(), linesPerCharge, right, top]);
  if (key === shownLines.key) return;
  const lines = fieldLines();
  shownLines = { key, parts: lines.flatMap(visibleParts),
    arrowheads: lines.flatMap(arrowheadPoints).filter(isVisible) };
}

// Field lines are drawn near the page and outside the charges.
function isVisible(p) {
  const { right, top } = edges();
  return Math.hypot(p.x, p.y, p.z) < 1.1 * Math.max(right, top) &&
    charges.every(c => !inPlay(c) || distance(c, p) > 0.9 * radius);
}

// The parts of a line to draw. Near a charge its points are very close
// together, so some are skipped.
function visibleParts(line) {
  const parts = [[]];
  for (const p of line) {
    const last = parts.at(-1).at(-1);
    if (last && distance(p, last) < 0.05) continue;
    if (isVisible(p)) parts.at(-1).push(p);
    else if (parts.at(-1).length) parts.push([]);
  }
  return parts.filter(part => part.length > 2);
}

// A line has one arrowhead in the middle. A long line has one near each end
// instead. Distances are measured along the line itself, so the arrowheads move
// smoothly with it.
function arrowheadPoints(line) {
  const lengths = [0];
  for (let i = 1; i < line.length; i++)
    lengths.push(lengths[i - 1] + distance(line[i], line[i - 1]));
  const total = lengths.at(-1), first = Math.min(total / 2, 1.5);
  return (total > 6 ? [first, total - first] : [first]).map(along => {
    const i = Math.max(1, lengths.findIndex(length => length >= along));
    const a = line[i - 1], b = line[i];
    const part = (along - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    return { x: a.x + part * (b.x - a.x),
             y: a.y + part * (b.y - a.y),
             z: a.z + part * (b.z - a.z) };
  });
}

function drawPiece(from, to) {
  // A white edge shows what is in front
  drawPath([from, to], "white", 0.06 * to.size, false, "butt");
  drawPath([from, to], green, thick * to.size);
}

function drawLineArrowhead(point) {
  const field = electricField(point);
  const tail = onScreen(move(point, field, -0.06));
  const head = onScreen(move(point, field, 0.06));
  drawPath(arrowhead(tail, head, 0.13 * head.size), green, 0.03 * head.size);
}

// While something moves, draw 30 times a second. That looks smooth, and more
// would only use up the battery.
let nextPicture, lastTime = 0;
function drawSoon(drawing = draw) {
  cancelAnimationFrame(nextPicture);
  nextPicture = requestAnimationFrame(time => {
    if (time - lastTime < 30) return drawSoon(drawing);
    lastTime = time;
    drawing();
  });
}

// Draw only inside this rectangle, until ctx.restore()
function clipTo(x, y, width, height) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
}

function usePen(color, width = thick) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = "round";
}

function drawLine(x1, y1, x2, y2, color, width) {
  usePen(color, width);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawRing(x, y, size, color, width = thick) {
  usePen(color, width);
  ctx.beginPath();
  ctx.arc(x, y, size, 0, 2 * Math.PI);
  ctx.stroke();
}

function drawPath(points, color, width, closed = false, cap = "round") {
  usePen(color, width);
  ctx.lineCap = cap;
  ctx.beginPath();
  for (const { x, y } of points) ctx.lineTo(x, y);
  if (closed) ctx.closePath();
  ctx.stroke();
}

function drawBox(x, y, half, color = "white") {
  ctx.fillStyle = color;
  ctx.fillRect(x - half, y - half, 2 * half, 2 * half);
  usePen(black);
  ctx.strokeRect(x - half, y - half, 2 * half, 2 * half);
}

// Where the points of a shape go in a small picture of it with its middle at
// (x, y)
function placeInBox(corners, x, y, scale) {
  const ys = corners.map(p => p.y);
  const middle = (Math.max(...ys) + Math.min(...ys)) / 2;
  return (p) => ({ x: x + scale * p.x, y: y + scale * (p.y - middle) });
}

// Here, place says where a point on the page goes on the screen.
function drawShape(shape, place) {
  const at = (p) => place({ x: shape.x + p.x, y: shape.y + p.y });
  drawPath(shape.corners.map(at), black, thick, true);
  for (const point of snapPoints(shape))
    drawDot(place(point).x, place(point).y, 0.045, black);

  const length = (side) => +side.toFixed(2) + " m";
  if (shape.sides.every(side => Math.abs(side - shape.sides[0]) < 0.005)) {
    const y = hasSideBelow(shape) ? shape.bottom - 0.17 : shape.top + 0.17;
    const label = at({ x: 0, y });
    drawText("sides " + length(shape.sides[0]), label.x, label.y, black);
  } else shape.middles.forEach((middle, i) => {
    // Opposite sides are equal
    if (shape === square && i > 1) return;
    const next = shape.corners[(i + 1) % shape.corners.length];
    const corner = shape.corners[i];
    // The direction away from the side
    let across = (next.y - corner.y) / shape.sides[i];
    let up = (corner.x - next.x) / shape.sides[i];
    // Make it point outward
    if (across * middle.x + up * middle.y < 0) { across = -across; up = -up; }
    const away = 0.17 + 0.17 * Math.abs(across) +
      (editing && shape === square ? 0.13 : 0);
    const label = at({ x: middle.x + away * across, y: middle.y + away * up });
    for (const edge of [true, false])
      drawText(length(shape.sides[i]), label.x, label.y, black, 15, edge);
  });
  // What can be dragged
  if (editing) for (const handle of handlesOf(shape)) {
    const { x, y } = place(handle);
    drawRing(x, y, 0.28, black);
  }
}

function drawCharge({ q }, { x, y, size }) {
  drawDot(x, y, radius * size, q > 0 ? red : blue);
  if (size > 0.6) drawRing(x, y, (radius - thick) * size, "white", medium);
  // A bare + or − is 1 nC or 1 μC
  if (Math.abs(q) !== 1) {
    const label = signed(q);
    drawText(label, x, y, "white", (label.length < 3 ? 20 : 15) * size);
  } else {
    const a = 0.08 * size, b = 0.01 * size, width = 0.03 * Math.max(size, 0.5);
    // The − sign
    drawLine(x - a, y - b, x + a, y + b, "white", width);
    // Makes it a +
    if (q > 0) drawLine(x + b, y - a, x - b, y + a, "white", width);
  }
}

// The probe, with an arrow for what it measures. A plain probe shows the field,
// unless that arrow is over 1 m long. A test charge shows the force on it,
// F = q E. With q in nC and E in N/C, F is in nN. With q in μC and E in
// 10³ N/C, F is in mN.
function drawProbe() {
  const { q } = probe, field = electricField(probe);
  drawRingFor(q, onScreen(probe));
  if (!showField || !Number.isFinite(field.E)) return;
  if (!q) {
    if (arrowScale * field.E < 1) drawFieldArrow(probe, field);
    return;
  }
  const across = forceScale * q * field.Ex, up = forceScale * q * field.Ey;
  const length = Math.hypot(across, up);
  if (length > 0.02)
    drawOnPage(probe, across, up, purple, 0.035, Math.min(0.14, 0.5 * length));
}

// The probe's ring: black with a dot at the exact point being measured. For a
// test charge it has the color and sign of the charge, and is white inside, so
// that it doesn't look like a source of the field.
const probeRadius = 0.14;        // meters
const dashes      = [0.05, 0.06];
const colorOf = (q) => q > 0 ? red : q < 0 ? blue : black;
function drawRingFor(q, { x, y, size }) {
  const color = colorOf(q), width = 0.03 * size, a = 0.07 * size;
  drawDot(x, y, probeRadius * size, "white");
  drawRing(x, y, probeRadius * size, color, width);
  if (!q) return drawDot(x, y, 0.03 * size, color);
  drawLine(x - a, y, x + a, y, color, width);
  if (q > 0) drawLine(x, y - a, x, y + a, color, width);
}

// +1 or −1. Unlike Math.sign, it is never 0, so labels have a side to go to
// when a length is zero.
const sideOf = (length) => length < 0 ? -1 : 1;

// An arc from the horizontal to the direction (dx, dy), as points around a
// center
function arc({ x, y }, dx, dy, size) {
  // From 0° to 90°
  const end = Math.atan2(Math.abs(dy), Math.abs(dx)), points = [];
  for (let i = 0; i <= 20; i++)
    points.push({ x: x + sideOf(dx) * size * Math.cos(end * i / 20),
                  y: y + sideOf(dy) * size * Math.sin(end * i / 20) });
  return points;
}

// Name the charges, and show the right triangle for the charge whose tab is
// open.
function drawGeometry() {
  const sources = chargesInPlay(), single = sources.length === 1;
  sources.forEach((charge, i) => {
    const dx = probe.x - charge.x, dy = probe.y - charge.y;
    const isOpen = single ? openTab !== "force" : openTab === String(i);
    if (showField && isOpen && Math.hypot(dx, dy) > 0.7) {
      const start = arc(charge, dx, dy, radius).at(-1);
      const end = arc(probe, -dx, -dy, probeRadius).at(-1);
      ctx.setLineDash(dashes);
      drawPath([start, end].map(onScreen), black, medium);
      // The sides Δx and Δy
      const corner = { x: probe.x, y: charge.y };
      drawPath([charge, corner, probe].map(onScreen), black, medium);
      ctx.setLineDash([]);
      drawPath(arc(charge, dx, dy, 0.42).map(onScreen), black, medium);
      const label = onScreen(arc(charge, dx, dy, 0.58)[10]);
      drawSymbol("θ", single ? "" : i + 1, label.x, label.y, black);
    }
    const { x, y, size } = onScreen(charge);
    drawSymbol("q", single ? "" : i + 1, x - 0.24 * size * sideOf(dx),
      y - 0.24 * size * sideOf(dy), black);
  });
}

// The probe and the paper under it, seen up close, with the field vector at a
// larger scale. A stronger field makes the view zoom out: the vector still
// looks longer, but it takes up more of the view while the probe and the paper
// shrink. A weaker field makes it zoom in.

// Meters of arrow per N/C, so 1 N/C is as long as the probe is wide
const closeScale = 0.28;
// 0 shows the net field, 1 each charge's field, 2 how those add up
let probeTab = 0;
let closeZoom;               // the zoom right now

function drawCloseView() {
  const { play, top, bar, close, small } = edges();
  const [left, above, width, height] = close;
  if (small && showCalculation) return;
  // The region's top left corner
  const x0 = left - play[2] / 2, y0 = play[3] / 2 + bar - above;
  // The probe
  const layout = closeLayout(), x = x0 + layout.x, y = y0 - layout.y;
  // A plain probe shows fields. A test charge shows forces, F = q E, which
  // point the other way if q is negative. A force of 0.1 nN is drawn as long as
  // a field of 1 N/C.
  const force = probe.q !== 0, letter = force ? "F" : "E";
  const color = force ? purple : green, sign = probe.q < 0 ? -1 : 1;
  const known = showField && Number.isFinite(electricField(probe).E);
  const parts = (known ? chargesInPlay() : [])
    .map(charge => electricField(probe, [charge]))
    .map(({ Ex, Ey }) => ({ Ex: sign * Ex, Ey: sign * Ey }));
  const tips = tipToTail(parts), net = tips.at(-1);

  // All tabs share one closeZoom, set by whatever reaches farthest in any of
  // them, so nothing moves when you switch. The closeZoom glides to its new
  // value instead of jumping.
  const reach = ({ Ex, Ey }) => Math.hypot(Ex, Ey);
  const farthest = Math.max(...parts.map(reach), ...tips.map(reach));
  const target = known || !closeZoom
    ? layout.room / closeScale / Math.hypot(farthest, 2) : closeZoom;
  closeZoom = closeZoom && Math.abs(closeZoom / target - 1) > 0.005
    ? closeZoom * (target / closeZoom) ** 0.4 : target;
  if (closeZoom !== target) drawSoon();

  ctx.fillStyle = "white";
  ctx.fillRect(x0, y0 - height, width, height);
  clipTo(x0, y0 - height, width, height);
  // The same paper as in the play area
  const gap = 0.35 * closeZoom, offset = ((top - probe.y) * closeZoom) % gap;
  if (gap > 0.02) {
    const first = y + offset + gap * Math.ceil((y0 - y - offset) / gap);
    for (let line = first; line > y0 - height; line -= gap)
      drawLine(x0, line, x0 + width, line, grey, thin * Math.min(1, closeZoom));
  }
  ctx.restore();
  drawPath([{ x: x0, y: y0 - height }, { x: x0, y: y0 },
    { x: x0 + width, y: y0 }], black, thick);

  clipTo(x0, y0 - height, width, height);
  drawRingFor(probe.q, { x, y, size: closeZoom });
  const at = ({ Ex, Ey }) => ({ x: x + closeZoom * closeScale * Ex,
                                y: y + closeZoom * closeScale * Ey });
  const shaft = clamp(0.03 * closeZoom, 0.03, 0.045);
  const vector = (from, to, color, width) => {
    const length = distance(from, to);
    const headSize = Math.min(0.12 + 1.5 * width, 0.4 * length);
    if (length > 0.01) drawVector(from, to, color, width, headSize);
  };
  let names = [];
  if (known && probeTab > 0) {
    // Each field starts at the probe or, for the sum, at the tip of the one
    // before it.
    const isSum = probeTab === 2;
    const arrows = parts.map((part, i) =>
      isSum ? [at(tips[i]), at(tips[i + 1])] : [at(tips[0]), at(part)]);
    if (isSum) vector(at(tips[0]), at(net), black, 2 * shaft);
    arrows.forEach(([from, to]) => vector(from, to, color, shaft));
    if (isSum) arrows.push([at(tips[0]), at(net)]);
    // The net field and a single charge's field have no number
    const numberOf = (index) =>
      parts.length === 1 || index === parts.length ? "" : index + 1;
    names = placeNames(arrows, 0.18, !isSum)
      .map(({ x, y, index }) => ({ x, y, number: numberOf(index) }));
  } else if (known) {
    const tip = at(net);
    // The components
    ctx.setLineDash(dashes);
    drawPath([{ x, y }, { x: tip.x, y }, tip], black, medium);
    ctx.setLineDash([]);
    vector({ x, y }, tip, color, shaft);
    if (distance({ x, y }, tip) > 0.3) {
      const below = clamp(0.14 * closeZoom + 0.1, 0.17, 0.4) * sideOf(net.Ey);
      const beside = 0.2 * sideOf(net.Ex);
      drawSymbol(letter, "x", (x + tip.x) / 2, y - below, black);
      drawSymbol(letter, "y", tip.x + beside, (y + tip.y) / 2, black);
    }
  }
  // Always large enough to see
  drawDot(x, y, Math.max(0.02, (force ? 0.015 : 0.03) * closeZoom),
    colorOf(probe.q));
  names.forEach(({ x, y, number }) => drawSymbol(letter, number, x, y, black));
  ctx.restore();
}

// A letter with a small subscript, and a white edge so that it can be read over
// lines
function drawSymbol(letter, subscript, x, y, color) {
  const letterWidth = textWidth(letter, 18), gap = letter === "q" ? 0.06 : 0.03;
  const start = x - 0.09;
  const after = start + letterWidth + gap +
    textWidth(String(subscript), 13) / 2;
  for (const edge of [true, false]) {
    drawText(letter, start + letterWidth / 2, y, color, 18, edge);
    drawText(subscript, after, y - 0.06, color, 13, edge, !edge);
  }
  // A slash across the tail of a q
  if (letter === "q")
    drawLine(start + 0.25 * letterWidth, y - 0.079,
             start + 1.1 * letterWidth, y - 0.049, color, 0.0115);
}

function drawDot(x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, size, 0, 2 * Math.PI);
  ctx.fill();
}

const setFont = (pixels) => ctx.font =
  `${pixels}px 'Architects Daughter', KaTeX_Main, KaTeX_Math, sans-serif`;

// In meters
function textWidth(text, pixels) {
  ctx.save();
  setFont(pixels);
  const { width } = ctx.measureText(text);
  ctx.restore();
  return width / scale;
}

function drawText(text, x, y, color, pixels = 15, whiteEdge = false,
    bold = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 / scale, -1 / scale);   // text is measured in pixels, with y down
  setFont(pixels);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  if (whiteEdge) {
    usePen("white", 6);
    ctx.strokeText(text, 0, 0);
  } else ctx.fillText(text, 0, 0);
  if (bold) {                         // thicker, for small text
    usePen(color, 0.25);
    ctx.strokeText(text, 0, 0);
  }
  ctx.restore();
}

// A charge with its sign, such as "+1" or "−0.5"
const signed = (q) => (q > 0 ? "+" : "−") + Math.abs(q);

const probeName = () => probe.q ? "test charge" : "probe";

// Change the text of part of the page. If it is the same, leave the page alone.
function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

function showText() {
  // The probe view's title and buttons are about the field at a probe, or the
  // force on a test charge.
  const force = probe.q !== 0, name = force ? "force" : "field";
  const views = [`net ${name}`, "each charge", "vector sum"];
  const tabs = $("#probeTabs");
  const isDefined = Number.isFinite(electricField(probe).E);
  setText("#probeTitle", (edges().small ? "" : probeName() + ": ") +
    (!showField ? `${name} hidden`
     : isDefined ? views[probeTab] : "undefined on a charge"));
  tabs.style.color = force ? purple : green;
  tabs.querySelectorAll("[role=tab]").forEach((tab, i) => {
    tab.ariaSelected = i === probeTab;
    tab.ariaLabel = views[i];
  });
  setText("#hide", showField ? "Hide" : "Show");
  // The button names the view it switches to
  setText("#view", showLines ? "Vectors" : "Field lines");

  setText("#hint",
    tooWide
      ? "This setup needs a bigger screen, so some things have moved"
    : editing && shapes.length === 0
      ? "Drag in a triangle or a square to edit it"
    : editing
      ? "Drag the circles to change the shape"
    : charges.length + shapes.length === 0
      ? "Tap a picture, or drag charges and shapes here"
    : showLines && !turned
      ? "Drag empty space to see it in 3D"
    : charges.some(c => c.pieces > 1)
      ? "Double-tap a stack to pop one off"
    : "");
}

// A number with two decimals, or as many as you ask for, never "-0.00"
function show(number, digits = 2) {
  return number.toLocaleString("en", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: "negative",
  });
}

// How far a point is from the straight line between a and b
function distanceToLine(point, a, b) {
  const x = b.x - a.x, y = b.y - a.y;
  const dot = (point.x - a.x) * x + (point.y - a.y) * y;
  const along = clamp(dot / (x * x + y * y || 1), 0, 1);
  return distance(point, { x: a.x + along * x, y: a.y + along * y });
}

// Choose the first of the spots for a name that is far enough from all arrows
// and other names, or else the spot with the most room.
function roomiest(spots, arrows, names, enough) {
  const roomAt = (spot) => Math.min(enough,
    ...arrows.map(([a, b]) => distanceToLine(spot, a, b)),
    ...names.map(name => distance(spot, name) - 0.6 * enough));
  const measured = spots.map(spot => ({ ...spot, room: roomAt(spot) }));
  return measured.reduce((a, b) => b.room > a.room + 0.04 * enough ? b : a);
}

// Put each name beside its arrow, at the spot that is farthest from the other
// arrows and names. If there is room, it can also go just past the tip. A name
// has an x, a y and the index of its arrow.
function placeNames(arrows, gap, pastTip = false) {
  const names = [], room = Math.abs(gap);
  arrows.forEach(([from, to], index) => {
    const w = to.x - from.x, h = to.y - from.y, length = Math.hypot(w, h);
    if (length < 0.35 * room) return;
    const spots = [0.5, 0.35, 0.65, 0.2, 0.8].flatMap(along =>
      [gap, -gap].map(aside => ({
        x: from.x + along * w - aside * h / length,
        y: from.y + along * h + aside * w / length,
      })));
    if (pastTip) spots.unshift({ x: to.x + room * w / length,
                                 y: to.y + room * h / length });
    const best = roomiest(spots, arrows, names, room);
    if (best.room > 0.55 * room) names.push({ ...best, index });
  });
  return names;
}

// The sum so far after each field, starting from zero
function tipToTail(parts) {
  const tips = [{ Ex: 0, Ey: 0 }];
  for (const { Ex, Ey } of parts)
    tips.push({ Ex: tips.at(-1).Ex + Ex, Ey: tips.at(-1).Ey + Ey });
  return tips;
}
