// specimens.src.mjs — editorial content for the bestiary.
// Rule codes are written entry by entry (state-major, colour-minor):
//   <write colour><turn N|R|L|U><next state>     e.g. Langton's ant = "1R0.0L0"
export const GROUPS = [
  { id: 'road', label: 'Road builders', hint: 'Eventually find a repeating highway and follow it forever.' },
  { id: 'tessel', label: 'Tessellators', hint: 'Keep growing, filling the plane with woven squares, mazes and rings.' },
  { id: 'still', label: 'Still lifes', hint: 'Stop drawing, settle into a loop, and never move house again.' },
  { id: 'wander', label: 'Wanderers', hint: 'No road and no rest: islands, vines and tangles that just keep growing.' },
];

export const SPECIMENS = [
  // ───────────────────────────── Road builders ─────────────────────────────
  {
    id: 'ant', group: 'road', name: "Langton's Ant",
    code: '1R0.0L0', states: 1, colors: 2, palette: 'ink',
    horizon: 2000000, thumbSteps: 12265,
    blurb: "The founding specimen. One state, two colours, two instructions: turn right on a blank square, left on a marked one, flipping the square underneath. It scribbles aimlessly for 9,977 steps — then abruptly leaves on a diagonal road it never abandons. Christopher Langton described it in 1986.",
    watch: 'Let it run a little past 9,977 steps and watch the mess turn into a road.',
  },
  {
    id: 'wanderer', group: 'road', name: 'The Long Wanderer',
    code: '0N1.0L0.1R0.1R1', states: 2, colors: 2, palette: 'red',
    horizon: 2000000, thumbSteps: 60424,
    blurb: "A chaotic scribbler for 58,840 steps before it notices the road. In our sample it was the first late bloomer we met and, for a while, the record holder. The highway that follows repeats every 198 steps and slips by (3, 5) cells each cycle.",
    watch: 'Scrub the speed up; the road appears somewhere in the mid-59,000s.'
  },
  {
    id: 'marathon', group: 'road', name: 'The Marathon',
    code: '0N1.1N0.1L1.0R0', states: 2, colors: 2, palette: 'red',
    horizon: 5000000, thumbSteps: 891098 + 154 * 8,
    blurb: "The longest prelude in our 1,000,000-step census of the whole two-by-two world: 891,098 steps of scattered, apparently aimless drawing before it abruptly takes off along a highway of period 154, drifting −5, −1 cells per cycle. It was still on that road at our five-million-step check — though longer runs on the stragglers have since found machines that wait even longer (Field notes, §3).",
    watch: 'At top speed the road appears after about nine seconds; the long wait is the point.',
  },
  {
    id: 'roundabout', group: 'road', name: 'The Roundabout',
    code: '0L1.1N0.1L0.0R1', states: 2, colors: 2, palette: 'red',
    horizon: 2000000, thumbSteps: 19343,
    blurb: "Wanders for 17,853 steps, wearing a small boot-shaped blot into the paper, then exits on a slow road: period 149, drifting two cells one way and one cell the other before repeating.",
  },
  {
    id: 'ladder', group: 'road', name: 'The Ladder',
    code: '1N1.1L1.1L1.0R0', states: 2, colors: 2, palette: 'red',
    horizon: 2000000, thumbSteps: 17939 + 26 * 60,
    blurb: "Most highways are single files of cells. This one is a ladder: a braided band five cells wide, with a lattice of gaps, laid down two rows at a time after a prelude of 17,939 steps. Its cycle is only 26 steps long.",
  },
  {
    id: 'painted', group: 'road', name: 'The Painted Highway',
    code: '1L0.2L1.2N0.2R0.0N1.0L1', states: 2, colors: 3, palette: 'multi',
    horizon: 2000000, thumbSteps: 30559,
    blurb: "A three-colour rule that exercises all six of its instructions. It drifts for 29,271 steps, then settles into a period-92 highway that slides four cells one way and two the other with every cycle.",
  },
  {
    id: 'thirdstate', group: 'road', name: 'The Third State',
    code: '1U1.1N2.0L1.1N2.1R0.1N0', states: 3, colors: 2, palette: 'red',
    horizon: 2000000, thumbSteps: 28476,
    blurb: "Three states, two colours, six instructions. Its wanderer is squat and boxy, but after 27,202 steps it too finds a road: period 91, moving four cells along one axis and one cell back along the other.",
  },

  // ────────────────────────────── Tessellators ─────────────────────────────
  {
    id: 'weaver', group: 'tessel', name: 'The Weaver',
    code: '2L0.2L1.2U1.2L0.2U0.1L0', states: 2, colors: 3, palette: 'multi',
    horizon: 1000000, thumbSteps: 150000,
    blurb: "Never settles into a road. Instead it lays down a slowly expanding square of cloth, a dense diagonal weave of two inks, and keeps on weaving: still growing when we stopped watching at one million steps.",
  },
  {
    id: 'squarespiral', group: 'tessel', name: 'The Square Spiral',
    code: '0R1.1R0.2N1.1L1.0L0.1U1', states: 2, colors: 3, palette: 'multi',
    horizon: 1000000, thumbSteps: 150000,
    blurb: "Concentric square bands, nested like a filing system. Every new frame encloses the last, and the rule shows no sign of tiring of them.",
  },
  {
    id: 'labyrinth', group: 'tessel', name: 'The Labyrinth',
    code: '1L0.2L0.1N1.2U0.2N0.1R1', states: 2, colors: 3, palette: 'multi',
    horizon: 1000000, thumbSteps: 250000,
    blurb: "A wall-builder. It walks a tightening square meander, packing the page with maze walls in two colours, and the maze simply keeps getting bigger.",
  },
  {
    id: 'pinwheel', group: 'tessel', name: 'The Pinwheel',
    code: '2L0.0R0.2L1.2R1.1L1.1U0', states: 2, colors: 3, palette: 'multi',
    horizon: 1000000, thumbSteps: 120000,
    blurb: "An octagonal pinwheel: two coloured fans chase each other around the centre, growing outward as they turn. It is still turning at one million steps.",
  },
  {
    id: 'sleeper', group: 'tessel', name: 'The Sleeper',
    code: '2R0.2R0.0L1.0L0.0R0.1R1', states: 2, colors: 3, palette: 'multi',
    horizon: 2000000, thumbSteps: 120000,
    blurb: "For a long while it merely grows a textured diamond. At step 284,414 it seemed to escape along a period-508 highway — and held that road for 46,058 steps, ninety full cycles, before the road gave out and it went back to its square. A cautionary tale about calling a highway too soon.",
  },
  {
    id: 'terraces', group: 'tessel', name: 'The Terraces',
    code: '1N1.1U1.1R2.0L2.1N0.0N2', states: 3, colors: 2, palette: 'red',
    horizon: 1000000, thumbSteps: 90000,
    blurb: "Three states conspire to build a cushion of nested diamonds. Fine checkered terraces repeat inward like contours on a map, and the cushion keeps on growing outward at one million steps.",
  },

  // ─────────────────────────────── Still lifes ─────────────────────────────
  {
    id: 'diamond', group: 'still', name: 'The Sleeping Diamond',
    code: '2N1.1L0.1N1.1L0.2R0.2L1', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 26000,
    blurb: "It fusses for 17,334 steps, then lies still. What remains is a broad diamond of two-colour confetti that repeats a four-step cycle forever without growing any further.",
  },
  {
    id: 'lacewing', group: 'still', name: 'The Lacewing',
    code: '2R0.1N1.0L1.1L1.2R1.2L0', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 32000,
    blurb: "An eight-step loop is all it settles into after 25,889 steps of restless drawing. The figure left behind is a folded lace of vermilion and teal with a ragged outline.",
  },
  {
    id: 'seafan', group: 'still', name: 'The Sea Fan',
    code: '2N1.1L1.0R0.2L0.0N0.1N0', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 28000,
    blurb: "Twenty-two thousand steps of drawing produce a feathery, branching fan. After step 22,792 it only shivers in place, repeating every 24 steps.",
  },
  {
    id: 'guest', group: 'still', name: 'The White Guest',
    code: '0N1.3R0.0L1.2U1.3U1.3U0.2L0.2L0', states: 2, colors: 4, palette: 'multi',
    horizon: 300000, thumbSteps: 24000,
    blurb: "A four-colour rule that fills a slab with teal and then leaves a small pale figure inside it, like a signature. After 17,851 steps it stops adding to the drawing and loops with period 8.",
  },
  {
    id: 'aquarium', group: 'still', name: 'The Aquarium',
    code: '2U2.2L2.0L0.1L2.2U0.2U0.1L1.2R1.1N1', states: 3, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 16000,
    blurb: "A three-state, three-colour rule. Teal water holds a pale, half-drawn creature; by step 8,594 the drawing is finished and the machine loops in place with period 12.",
  },
  {
    id: 'latesleeper', group: 'still', name: 'The Late Sleeper',
    code: '0L1.0N0.1L0.0L1', states: 2, colors: 2, palette: 'ink',
    horizon: 5000000, thumbSteps: 825000,
    blurb: "The last machine to settle in our 1,000,000-step census of the two-by-two world. It creeps outward for 821,336 steps before the board finally locks into a 72-step cycle; it was still repeating there at five million steps.",
  },
  {
    id: 'arches', group: 'still', name: 'Twin Arches',
    code: '2L2.1R0.2N1.2N2.0L0.0L0.1N0.2U0.1R2', states: 3, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 12000,
    blurb: "Two linked loops are all this rule keeps. By step 4,468 the painting is complete, and it has repeated the same four-step cycle ever since.",
  },

  // ──────────────────────────────── Wanderers ──────────────────────────────
  {
    id: 'rorschach', group: 'wander', name: 'The Rorschach',
    code: '1L0.2N1.2N0.2N0.1L1.1U0', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 80000,
    blurb: "An inkblot that keeps finding new lobes to grow. It is clearly going somewhere — the bounding box is 242 by 331 cells at 300,000 steps — but no one has told it where.",
  },
  {
    id: 'vine', group: 'wander', name: 'The Vine',
    code: '0R1.0R1.2L0.2L1.0N0.1U0', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 50000,
    blurb: "A vine that climbs diagonally across the page, sprouting two-coloured leaves all along its length. By 300,000 steps it reaches from corner to far corner of any sheet you give it.",
  },
  {
    id: 'sleepers', group: 'wander', name: 'The Permanent Way',
    code: '0L1.0L0.1N1.2N0.0R1.0R1', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 30000,
    blurb: "It lays a diagonal railway: a teal lattice girder that extends cell by cell, growing a truss pattern as it goes. At 300,000 steps the track is more than 6,000 cells long.",
  },
  {
    id: 'crown', group: 'wander', name: 'The Crown',
    code: '1N1.2L0.2N0.1U0.1L0.1R0', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 70000,
    blurb: "An asymmetric growth with three horns and a hollow middle — a shape that looks drawn by a shaky hand. It never repeats, and at 300,000 steps it is still adding to itself.",
  },
  {
    id: 'archipelago', group: 'wander', name: 'The Archipelago',
    code: '1N1.3R1.1U1.3L1.2L0.0R0.2N1.3N1', states: 2, colors: 4, palette: 'multi',
    horizon: 300000, thumbSteps: 80000,
    blurb: "Teal channels and ochre islands. This four-colour rule grows a loose, linked archipelago of blobs that never merges into one continent and never settles down.",
  },
  {
    id: 'tangle', group: 'wander', name: 'The Tangle',
    code: '1L1.0U1.0R1.1N0.2N1.1R1', states: 2, colors: 3, palette: 'multi',
    horizon: 300000, thumbSteps: 70000,
    blurb: "A bramble of tendrils that keeps finding new corners to explore. No road, no loop — just an island with a ragged coastline and a lot of unfinished business.",
  },
];
