// ----- Physics (SI units: meters, coulombs, newtons per coulomb) -----

const k  = 8.99e9;   // Coulomb constant, N m² / C²

// The units of charge to choose from, in coulombs. One μC is 1000 nC, so its
// field is 1000 times as strong. With μC, fields are kept in 10³ N/C, so that
// the numbers and arrows are as easy to read as with nC.
const units = {
  nC: { charge: 1e-9, field: 1 },
  μC: { charge: 1e-6, field: 1000 },
};
let unit = "nC";

// Positions are in meters from the center of the play area: x right and y up on
// the page, and z out of the page towards you. The charges and the probe lie on
// the page, at z = 0. Each charge is { q, x, y, pieces }: q is in nC or μC, and
// pieces is how many were combined.
let charges = [];

// Where we measure the field. Give it a charge q and it is a test charge, which
// feels a force but is too small to change the field, so it is not in the list
// of charges.
const probe = { q: 0, x: 0, y: 0 };

// Coulomb's law, summed over the charges:  E = k q / r²,  pointing along r,
// where r goes from the charge to the point.
function electricField(point, sources = chargesInPlay()) {
  let Ex = 0, Ey = 0, Ez = 0, sizes = 0;
  for (const charge of sources) {
    const rx = point.x - charge.x;
    const ry = point.y - charge.y;
    const rz = point.z ?? 0;
    const r  = Math.hypot(rx, ry, rz);
    // In N/C or 10³ N/C
    const E  = k * charge.q * units[unit].charge / r**2 / units[unit].field;
    Ex += E * rx / r;
    Ey += E * ry / r;
    Ez += E * rz / r;
    sizes += Math.abs(E);
  }
  const E = Math.hypot(Ex, Ey, Ez);
  // uncancelled is near 0 where the fields cancel
  return { Ex, Ey, Ez, E, uncancelled: E / sizes };
}

// The charges in the play area. Like charges held at the same place count as
// one.
function chargesInPlay() {
  const sources = [];
  for (const { q, x, y } of charges.filter(inPlay)) {
    const same = sources.find(c => together(c, { x, y }));
    if (same) same.q += q;
    else sources.push({ q, x, y });
  }
  return sources;
}

// ----- Distances between points -----

const distance = (a, b) =>
  Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const together = (a, b) => distance(a, b) < 0.001;

// The item in the list closest to a point, if any is within reach
function nearest(point, list, reach) {
  const close = list.filter(item => distance(item, point) < reach);
  return close.sort((a, b) => distance(a, point) - distance(b, point))[0];
}
