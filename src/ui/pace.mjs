// Keeps the words in the bubble level with the voice.
// Recordings start and end with silence. This finds where the voice really begins and ends, in samples.
export function trim(audio, rate, quiet = 0.02) {
  let a = 0, b = audio.length - 1; while (a < b && Math.abs(audio[a]) < quiet) a++; while (b > a && Math.abs(audio[b]) < quiet) b--;
  return a >= b ? [0, audio.length] : [Math.max(0, a - Math.round(rate * 0.02)), Math.min(audio.length, b + Math.round(rate * 0.18))];
}
// When each word starts, from 0 to 1 through the sentence. Longer words take longer, and punctuation adds a pause.
export function pace(sentence) {
  const words = [...sentence.matchAll(/\S+/g)], cost = words.map(([w]) => 2 + (/^\d+\W*$/.test(w) ? w.length * 3 : w.length) + (/[,;:]$/.test(w) ? 4 : /[.!?]$/.test(w) ? 5 : 0));
  const total = cost.reduce((x, y) => x + y, 0) - (/[.!?]$/.test(sentence) ? 5 : 0); let sum = 0;
  return words.map((w, i) => { const at = sum / total; sum += cost[i]; return { at, end: w.index + w[0].length }; });
}
