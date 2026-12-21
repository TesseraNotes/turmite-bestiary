// canon.mjs — canonical form of a turmite under behaviour-preserving symmetries:
//   * mirror reflection of the plane (R <-> L)
//   * relabelling of states, keeping the starting state 0
//   * relabelling of colours, keeping the background colour 0
import { formatCode } from './turmite.mjs';

function permutationsFixingZero(n) {
  // all permutations of [0..n-1] with p[0] = 0
  const rest = Array.from({ length: n - 1 }, (_, i) => i + 1);
  const out = [];
  const permute = (arr, k) => {
    if (k === arr.length) { out.push([0, ...arr]); return; }
    for (let i = k; i < arr.length; i++) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      permute(arr, k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  permute(rest, 0);
  return out;
}

const MIRROR_TURN = [0, 2, 1, 3]; // N->N, R<->L, U->U

export function transformedCode(rule, sp, cp, mirror) {
  const { states: S, colors: C } = rule;
  const parts = [];
  for (let s = 0; s < S; s++) {
    for (let c = 0; c < C; c++) {
      const i = sp[s] * C + cp[c];
      const w = cp[rule.write[i]];
      let t = rule.turn[i];
      if (mirror) t = MIRROR_TURN[t];
      const nx = sp[rule.next[i]];
      parts.push(w.toString(36).toUpperCase() + 'NRLU'[t] + nx.toString(36).toUpperCase());
    }
  }
  return parts.join('.');
}

export function canonicalCode(rule) {
  const sps = permutationsFixingZero(rule.states);
  const cps = permutationsFixingZero(rule.colors);
  let best = null;
  for (const sp of sps) for (const cp of cps) for (const mirror of [false, true]) {
    const code = transformedCode(rule, sp, cp, mirror);
    if (best === null || code < best) best = code;
  }
  return best;
}
