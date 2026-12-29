// Splits a reply into the pieces that are spoken one at a time. Very short ones ("What?") join the next, so they sound natural.
export const sentences = (t) => (t.match(/[^.!?]+(?:[.!?]+["')]*|$)\s*/g) || [t]).reduce((a, s) => { a.length && a[a.length - 1].length < 14 ? (a[a.length - 1] += s) : a.push(s); return a; }, []).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s)).flatMap(clauses);
// A long sentence is made in parts, split at commas, so you are not kept waiting for all of it.
function clauses(s) {
  if (s.length <= 70) return [s];
  const out = ['']; for (const c of s.match(/[^,;:]+(?:[,;:]+(?=\s)\s*|[,;:]+|$)/g) || [s]) { const now = out.at(-1); now.length >= 28 && c.trim().length >= 12 ? out.push(c) : (out[out.length - 1] += c); }
  return out.map((x) => x.trim()).filter(Boolean);
}
