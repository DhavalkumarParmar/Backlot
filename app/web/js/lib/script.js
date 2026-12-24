// Script reading time, sections and checks.
const FILLERS = ['basically', 'actually', 'literally', 'really', 'very', 'just', 'kind of', 'sort of', 'you know,', 'i mean', 'in order to', 'at the end of the day', 'without further ado', 'before we get started', 'before we begin', 'don\'t forget to', 'as i said', 'needless to say', 'so yeah'];

/** Splits a script into sections at "# Heading" lines. [Bracketed] lines and text are cues, not speech. */
export function parseScript(text, wpm = 150) {
  const sections = [];
  let cur = { name: 'Opening', lines: [], start: 0 };
  let offset = 0;
  for (const line of text.split('\n')) {
    const h = line.match(/^#{1,3}\s+(.+)/);
    if (h) {
      if (cur.lines.some(l => l.trim()) || sections.length) sections.push(cur);
      cur = { name: h[1].trim(), lines: [], start: offset };
    } else cur.lines.push(line);
    offset += line.length + 1;
  }
  sections.push(cur);
  let t = 0;
  return sections.filter((s, i) => i || s.lines.some(l => l.trim()) || sections.length === 1).map(s => {
    const raw = s.lines.join('\n'), spoken = stripCues(raw);
    const words = countWords(spoken), secs = words / wpm * 60;
    const o = { name: s.name, start: s.start, raw, spoken, words, secs, at: t, cues: (raw.match(/\[[^\]]+\]/g) || []).length };
    t += secs;
    return o;
  });
}
export const stripCues = s => s.replace(/\[[^\]]*\]/g, ' ').replace(/^#{1,3}\s+.*$/gm, '').replace(/[ \t]+/g, ' ').trim();
export const countWords = s => (s.match(/[\p{L}\p{M}\p{N}'’-]+/gu) || []).length;
export const sentences = s => s.replace(/\s+/g, ' ').split(/(?<=[.!?।…])\s+/).map(x => x.trim()).filter(x => countWords(x));

export function reviewScript(text, wpm = 150, format = 'long') {
  const sections = parseScript(text, wpm);
  const spoken = stripCues(text), n = countWords(spoken), secs = n / wpm * 60;
  if (!n) return { sections, words: 0, secs: 0, checks: [], fillers: [] };
  const sent = sentences(spoken), longS = sent.filter(s => countWords(s) > 25);
  const fillers = FILLERS.map(f => [f, (spoken.toLowerCase().match(new RegExp(`(?<![\\p{L}'])${f}(?![\\p{L}'])`, 'gu')) || []).length])
    .filter(([, c]) => c).sort((a, b) => b[1] - a[1]);
  const fillN = fillers.reduce((a, [, c]) => a + c, 0);
  const hookWords = Math.round(wpm * (format === 'short' ? 3 : 15) / 60);
  const opening = spoken.split(/\s+/).slice(0, hookWords).join(' ');
  const slowOpen = /\b(welcome (back )?to|my name is|in (this|today's) video|hey (guys|everyone|everybody)|hello (guys|everyone|friends)|make sure (you|to) subscribe|before we (get )?start)/i.exec(spoken.split(/\s+/).slice(0, 45).join(' '));
  const gap = longestCueGap(text, wpm), limit = format === 'short' ? 8 : 40;
  const you = (spoken.match(/\b(you|your|you're|yourself|aap|aapke|aapka|tum)\b/gi) || []).length;
  const ask = /\b(subscribe|like this|comment|link in the description|next (video|one)|watch (this|that)|this video|see you (there|in))\b/i.test(sections.at(-1).spoken) || /\b(subscribe|comment|next video)\b/i.test(spoken.slice(-400));
  const checks = [
    { ok: !slowOpen, label: 'Gets to the point', why: slowOpen ? `The opening spends time on “${slowOpen[0]}”. Start with the reason to stay.` : `First ${format === 'short' ? 3 : 15} seconds: “${opening}…”` },
    { ok: gap.secs <= limit, label: 'Changes on screen', why: gap.cues === 0 ? `No [visual cues] yet. Add one at least every ${limit} seconds, like [cut to map].` : gap.secs > limit ? `${Math.round(gap.secs)} seconds with no visual cue, ${gap.where}. Add a cut, prop, graphic or change of scene.` : `Longest stretch without a cue: ${Math.round(gap.secs)} seconds.` },
    { ok: longS.length <= sent.length * 0.12, label: 'Easy to say aloud', why: longS.length ? `${longS.length} of ${sent.length} sentences ${longS.length === 1 ? 'runs' : 'run'} past 25 words. Longest: “${longS.sort((a, b) => countWords(b) - countWords(a))[0].slice(0, 90)}…”` : 'No sentence runs past 25 words.' },
    { ok: fillN / n <= 0.015, label: 'Little filler', why: fillers.length ? fillers.slice(0, 5).map(([f, c]) => `“${f}” ×${c}`).join(', ') : 'No filler words found.' },
    { ok: you / n >= 0.008, label: 'Talks to the viewer', why: you ? `Says “you” or “your” ${you} times.` : 'Never says “you”. Speak to one person.' },
    { ok: ask, label: 'Ends with a next step', why: ask ? 'The ending gives the viewer something to do.' : 'The ending has no next step. Point to one related video.' },
  ];
  return { sections, words: n, secs, checks, fillers, sentences: sent.length };
}

function longestCueGap(text, wpm) {
  let best = 0, at = 0, t = 0, last = 0, cues = 0;
  const step = s => { t += countWords(s) / wpm * 60; if (t - last > best) { best = t - last; at = last; } };
  for (const part of text.replace(/^#{1,3}\s+.*$/gm, '').split(/(\[[^\]]+\])/)) {
    if (/^\[[^\]]+\]$/.test(part)) { cues++; last = t; } else step(part);
  }
  const m = Math.floor(at / 60), s = Math.round(at % 60);
  return { secs: best, cues, where: `starting around ${m}:${String(s).padStart(2, '0')}` };
}

export const TEMPLATES = {
  explainer: { name: 'Explainer', format: 'long', text: `# Hook\nSay the most surprising true thing about the topic.\n[show it on screen]\nThen ask the question this video answers.\n\n# Why it matters\nWho runs into this, and what does it cost them?\n[real example]\n\n# The simple version\nExplain it in two sentences, as if to a friend.\n[diagram]\n\n# The part people get wrong\nName the common belief. Show why it breaks.\n[side by side]\n\n# The full answer\nPut the pieces together. Answer the question from the hook.\n[callback to the opening shot]\n\n# Next step\nPoint to the one video that naturally follows this one.` },
  story: { name: 'Story', format: 'long', text: `# Hook\nStart at the tensest moment. One or two sentences.\n[the moment, no context]\n\n# How it began\nWhat did they want? What was in the way?\n[place and people]\n\n# First turn\nSomething changes. The easy plan stops working.\n[reaction]\n\n# Low point\nThe moment it looks lost. Slow down here.\n[quiet shot]\n\n# The turn\nWhat did they notice, try or risk?\n[action]\n\n# Outcome\nReturn to the opening moment. Now the viewer understands it.\n[same shot as the opening]\n\n# What it means\nOne idea the viewer keeps. Then point to the next story.` },
  tutorial: { name: 'Tutorial', format: 'long', text: `# Hook\nShow the finished result.\n[finished result]\nSay how long it takes and what you need.\n\n# What you need\nOnly the essentials. Offer a cheaper option.\n[everything laid out]\n\n# Step 1\nDo it, then explain why.\n[close-up]\n\n# Step 2\nDo it, then show what a mistake looks like.\n[mistake, then fix]\n\n# Step 3\nThe step that makes the biggest difference.\n[close-up]\n\n# Check your work\nHow do you know it's right?\n[test]\n\n# Next step\nWhat should they try now that they can do this?` },
  list: { name: 'List', format: 'long', text: `# Hook\nPromise the best one and say when it comes.\n[quick flashes of the list]\n\n# Number 5\nStart with a strong one, not the weakest.\n[visual]\n\n# Number 4\nChange the pace: shorter, funnier or stranger.\n[visual]\n\n# Number 3\nThe one people will argue about in the comments.\n[visual]\n\n# Number 2\nHint at number 1 before you move on.\n[visual]\n\n# Number 1\nDeliver on the hook. Give it the most time.\n[best visual]\n\n# Next step\nAsk which one you missed.` },
  review: { name: 'Review', format: 'long', text: `# Hook\nGive the verdict in one sentence, with one catch.\n[product in use]\n\n# Who it's for\nAnd who should skip it.\n[price on screen]\n\n# What's good\nThree things you only learn by using it.\n[real use]\n\n# What's not\nBe specific. Show the problem happening.\n[the problem]\n\n# Against the others\nCompare it with the one people are deciding between.\n[side by side]\n\n# Verdict\nBuy, wait or skip. Say what would change your mind.\n\n# Next step\nPoint to the comparison or set-up video.` },
  short: { name: 'Short', format: 'short', text: `# Hook\nOne line that raises a question.\n[most striking shot first]\n\n# Build\nTwo or three quick beats. One idea each.\n[cut]\nKeep every line under ten words.\n[cut]\n\n# Payoff\nAnswer it. End on the line that loops back to the start.\n[final shot matches the first]` },
};
