// Splits a reply into the pieces that are spoken one at a time. Very short ones ("What?") join the next, so they sound natural.
export const sentences = (t) => (t.match(/[^.!?]+(?:[.!?]+["')]*|$)\s*/g) || [t]).reduce((a, s) => { a.length && a[a.length - 1].length < 14 ? (a[a.length - 1] += s) : a.push(s); return a; }, []).map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
