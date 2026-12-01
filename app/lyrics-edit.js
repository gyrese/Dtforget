// Keep existing word timings; interpolate edits only inside the changed passage.
export function editLyrics(words, text) {
  if (typeof text !== 'string' || text.length > 100000) throw new Error('Paroles invalides.');
  let gap = false;
  const tokens = [];
  for (const line of text.split(/\r?\n/)) {
    let first = true;
    for (const part of line.match(/\[|\]|[^\s\[\]]+/g) || []) {
      if (part === '[') { gap = true; continue; }
      if (part === ']') { gap = false; continue; }
      if (part.length > 80) throw new Error('Un mot dépasse 80 caractères.');
      tokens.push({ x: part, gap, ...(first ? { br: true } : {}) }); first = false;
    }
  }
  if (!tokens.length || tokens.length > 3000 || !tokens.some(w => w.gap))
    throw new Error('Gardez des paroles et au moins un mot à deviner entre crochets.');
  const gapStart = tokens.findIndex(w => w.gap), gapEnd = tokens.findLastIndex(w => w.gap);
  if (tokens.slice(gapStart, gapEnd + 1).some(w => !w.gap))
    throw new Error('Les mots à deviner doivent former un seul passage continu.');
  const norm = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const n = words.length, m = tokens.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  const same = (i,j) => norm(words[i].x) === norm(tokens[j].x) && words[i].gap === tokens[j].gap;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    dp[i][j] = Math.min(dp[i-1][j]+1, dp[i][j-1]+1, dp[i-1][j-1]+(same(i-1,j-1)?0:1));
  const anchors = [];
  let i = n, j = m;
  while (i || j) {
    if (i && j && dp[i][j] === dp[i-1][j-1]+(same(i-1,j-1)?0:1)) {
      i--; j--;
      if (same(i,j)) anchors.push([j,words[i]]);
    } else if (i && dp[i][j] === dp[i-1][j]+1) i--;
    else j--;
  }
  anchors.reverse();
  // The cut boundary remains fixed, including when a missing word is added there.
  const firstGap = words.findIndex(w => w.gap), lastGap = words.findLastIndex(w => w.gap);
  const sections = [
    [tokens.map((w,k) => k < gapStart ? k : -1).filter(k => k >= 0), words.slice(0,firstGap), words[0].t, words[firstGap].t],
    [tokens.map((w,k) => w.gap ? k : -1).filter(k => k >= 0), words.slice(firstGap,lastGap+1), words[firstGap].t, words[lastGap].e],
    [tokens.map((w,k) => k > gapEnd ? k : -1).filter(k => k >= 0), words.slice(lastGap+1), words[lastGap].e, words.at(-1).e],
  ];
  for (const [indices, originals, start, end] of sections) {
    if (!indices.length) continue;
    const relevant = anchors.filter(([k,w]) => indices.includes(k) && originals.includes(w));
    let pos = 0, at = start;
    for (const [k,w] of [...relevant, [Infinity,{t:end,e:end}]]) {
      const next = k === Infinity ? indices.length : indices.indexOf(k);
      const count = next-pos;
      let span = Math.max(0,w.t-at);
      // A word inserted in a fully occupied interval shares its neighbour's duration.
      if (count && span < 0.001 && pos > 0) {
        const previous = tokens[indices[pos-1]];
        at = previous.t + (previous.e-previous.t)/(count+1);
        previous.e = at;
        span = Math.max(0,w.t-at);
      }
      if (count && span < 0.001 && k !== Infinity && w.e > w.t) {
        span = (w.e-w.t)*count/(count+1);
      }
      for (let z=0;z<count;z++) Object.assign(tokens[indices[pos+z]], {t:at+span*z/count,e:at+span*(z+1)/count});
      if (k !== Infinity) { Object.assign(tokens[k], {t:Math.max(w.t,at+span),e:w.e}); at=w.e; }
      pos=next+1;
    }
  }
  return tokens;
}
