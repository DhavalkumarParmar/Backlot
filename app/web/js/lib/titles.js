// Title checks and formulas. The checks are craft rules of thumb, not a click prediction,
// and the page says so: only YouTube's own Test & compare can tell you what gets clicked.

const VAGUE = /\b(amazing|awesome|incredible|interesting|stuff|things|video|vlog|update|random|must watch|you need to see|best ever)\b/i;
const FILLER_START = /^(in this video|welcome|hello|hey guys|my new|a video|here is|this is|watch)\b/i;
const HOOKS = [
  ['a question', /\?|^(how|why|what|when|who|which|can|is|are|does|kya|kaise|kyu)\b/i],
  ['a number', /\d/],
  ['a contrast', /\b(more|less|\w{2,}er) than\b|\b(but|vs\.?|versus|without|instead|not|never|no|don't|until|before|after|only)\b/i],
  ['stakes', /\b(worst|dangerous|mistakes?|wrong|lost|broke|fail(ed|s)?|ruin(ed|s)?|warning|stop|secret|hidden|truth|nobody|impossible|risk|kill(ed|s|ing)?|end(ed|s)?)\b/i],
  ['a personal test', /\b(i|we) (tried|tested|spent|built|made|quit|asked|bought|survived|ate|lived|trained|learned|found|went)\b/i],
  ['a promise', /\b(how to|learn|get|save|make|build|grow|fix|guide|explained|in \d+ (minutes?|days?|steps?))\b/i],
];

export const len = t => [...t].length;

export function checkTitle(title, keyword = '') {
  const t = title.trim(), n = len(t), low = t.toLowerCase(), kw = keyword.trim().toLowerCase();
  const caps = (t.match(/\b\p{Lu}{2,}\b/gu) || []), wordsN = t.split(/\s+/).length;
  const hooks = HOOKS.filter(([, re]) => re.test(t)).map(([n]) => n);
  const pos = kw ? low.indexOf(kw) : -1;
  const kwWords = kw.split(/\s+/).filter(Boolean);
  const loose = kw && pos < 0 && kwWords.every(w => low.includes(w));
  const list = [
    { id: 'length', label: 'Fits without being cut', ok: n <= 60, warn: n <= 70,
      why: n > 100 ? `${n} characters. YouTube won't accept more than 100.` : n > 60 ? `${n} characters. Phones and suggested videos often cut titles after about 60, so keep the point early.` : n < 20 ? `${n} characters. Short is fine if the thumbnail carries the rest.` : `${n} characters.` },
    { id: 'hook', label: 'Gives a reason to click', ok: hooks.length >= 1, warn: true,
      why: hooks.length ? `Uses ${hooks.slice(0, 3).join(', ')}.` : 'No question, number, contrast, stakes, test or promise found. Add one, unless the thumbnail does that job.' },
    { id: 'front', label: 'Starts strong', ok: !FILLER_START.test(t) && !/^[^\p{L}\p{N}“"'(\[]/u.test(t), warn: false,
      why: FILLER_START.test(t) ? 'The first words say nothing about the video. Cut them.' : 'The first words carry meaning.' },
    { id: 'specific', label: 'Specific words', ok: !VAGUE.test(t), warn: true,
      why: VAGUE.test(t) ? `“${t.match(VAGUE)[0]}” could describe any video. Swap it for a concrete detail.` : 'No vague filler words.' },
    { id: 'calm', label: 'Easy to read', ok: caps.length <= Math.max(1, wordsN * 0.25) && !/[!?]{2,}/.test(t) && (t.match(/\p{Extended_Pictographic}/gu) || []).length <= 1, warn: true,
      why: caps.length > Math.max(1, wordsN * 0.25) ? 'Too many words in capitals. Keep one at most, so it stands out.' : /[!?]{2,}/.test(t) ? 'Repeated punctuation looks like spam.' : 'Clean punctuation and capitals.' },
  ];
  if (kw) list.push({ id: 'keyword', label: 'Uses your keyword', ok: pos >= 0 && pos <= 30 || loose, warn: pos > 30,
    why: pos < 0 ? (loose ? 'All the keyword\'s words are there, in a different order.' : `“${keyword.trim()}” isn't in the title. That's fine for browse traffic, but it matters if you want search views.`) : pos > 30 ? 'It appears late. Move it into the first half.' : 'It appears early.' });
  return { n, hooks, checks: list, passed: list.filter(c => c.ok).length, total: list.length };
}

// {topic} is filled in from the box; other [slots] are for the creator to fill.
export const FORMULAS = [
  { g: 'Curiosity', f: 'Why {topic} is not what you think' }, { g: 'Curiosity', f: 'The {topic} nobody talks about' },
  { g: 'Curiosity', f: 'What {topic} looks like after [time]' }, { g: 'Curiosity', f: 'The problem with {topic}' },
  { g: 'Curiosity', f: 'How {topic} really works' }, { g: 'Curiosity', f: '{topic}, explained with [everyday object]' },
  { g: 'Personal test', f: 'I tried {topic} for [number] days' }, { g: 'Personal test', f: 'I spent [amount] on {topic} so you don\'t have to' },
  { g: 'Personal test', f: 'I asked [number] experts about {topic}' }, { g: 'Personal test', f: 'I quit {topic}. Here\'s what changed' },
  { g: 'Personal test', f: 'Cheap vs expensive {topic}: can you tell?' }, { g: 'Personal test', f: 'I made every {topic} mistake in one day' },
  { g: 'How to', f: 'How to start {topic} with [limit]' }, { g: 'How to', f: '{topic} in [number] minutes' },
  { g: 'How to', f: 'Learn {topic} the way [expert] does' }, { g: 'How to', f: 'The only {topic} guide a beginner needs' },
  { g: 'How to', f: 'How I got [result] with {topic}' }, { g: 'How to', f: 'Fix your {topic} in one afternoon' },
  { g: 'List', f: '[Number] {topic} mistakes you\'re making' }, { g: 'List', f: '[Number] levels of {topic}' },
  { g: 'List', f: '[Number] things I wish I knew before {topic}' }, { g: 'List', f: 'Ranking every {topic} from worst to best' },
  { g: 'List', f: 'The [number] {topic} that are actually worth it' }, { g: 'List', f: '{topic}: [number] rules I never break' },
  { g: 'Contrast', f: 'Stop doing {topic} like this' }, { g: 'Contrast', f: '{topic} vs [alternative]: the honest answer' },
  { g: 'Contrast', f: '{topic} without [usual requirement]' }, { g: 'Contrast', f: 'Everyone is wrong about {topic}' },
  { g: 'Contrast', f: 'Good {topic} vs great {topic}' }, { g: 'Contrast', f: 'Before you try {topic}, watch this' },
  { g: 'Story', f: 'The [person] who changed {topic} forever' }, { g: 'Story', f: 'How {topic} almost [ended badly]' },
  { g: 'Story', f: 'Inside the world\'s [extreme] {topic}' }, { g: 'Story', f: 'The day {topic} went wrong' },
];
export const fill = (f, topic) => {
  const s = f.replaceAll('{topic}', topic.trim() || 'your topic');
  return s[0].toUpperCase() + s.slice(1);
};

export const HOOKS_LIB = [
  { g: 'Open a question', t: 'Everyone starts {topic} the same way. So why do most people give up?', why: 'Sets a common habit against a problem. The viewer waits for the answer.' },
  { g: 'Open a question', t: 'There\'s one part of {topic} that nobody explains. It changes everything after it.', why: 'Names a gap in what the viewer knows without giving it away.' },
  { g: 'Open a question', t: 'What happens if you do {topic} every day for a year? I kept count.', why: 'A question with proof already promised.' },
  { g: 'Start in the action', t: 'It\'s day [12], and this is the moment my {topic} fell apart.', why: 'Starts at the most tense point. You go back and explain after.' },
  { g: 'Start in the action', t: 'I have [ten minutes] and [one try] to get {topic} right.', why: 'A clock and a limit create tension with no set-up.' },
  { g: 'Start in the action', t: 'This was working perfectly. Then I noticed [this].', why: 'A turn in the first two sentences.' },
  { g: 'Show the result first', t: 'This is what my {topic} looked like on day one. This is today.', why: 'The proof comes first, so the viewer stays for the method.' },
  { g: 'Show the result first', t: 'By the end of this video you\'ll be able to [do this]. Here\'s mine, finished.', why: 'A clear promise plus evidence that it\'s real.' },
  { g: 'Show the result first', t: '[Number] in [time]. No [usual requirement]. Here\'s how I did it with {topic}.', why: 'Result, time and constraint in one breath.' },
  { g: 'Challenge a belief', t: 'You\'ve been told to [common advice] for {topic}. I think that\'s backwards.', why: 'Disagreement holds attention, as long as you back it up quickly.' },
  { g: 'Challenge a belief', t: 'The popular way to do {topic} is popular because it\'s easy, not because it works.', why: 'Explains why the viewer hasn\'t heard your view before.' },
  { g: 'Challenge a belief', t: 'I was wrong about {topic}. This is what changed my mind.', why: 'Admitting a mistake earns trust and opens a story.' },
  { g: 'Name the viewer', t: 'If you\'ve started {topic} three times and quit three times, this one is for you.', why: 'The right viewer hears themselves in it.' },
  { g: 'Name the viewer', t: 'You don\'t have [time or money] for {topic}. Neither did I.', why: 'Removes the first objection and puts you on their side.' },
  { g: 'Name the viewer', t: 'There are two kinds of people who do {topic}. Which one are you?', why: 'People want to place themselves.' },
  { g: 'Raise the stakes', t: 'This {topic} mistake cost me [amount]. It takes [seconds] to avoid.', why: 'A big loss beside a small fix.' },
  { g: 'Raise the stakes', t: 'In [time], {topic} won\'t work the way it does now.', why: 'Gives a reason to watch today. Only use it when it\'s true.' },
  { g: 'Raise the stakes', t: 'Most people find out about this part of {topic} too late.', why: 'Creates a fear of missing something, then you deliver it.' },
  { g: 'For Shorts', t: '{topic} in three steps. The second one surprises everyone.', why: 'Short, countable, and it keeps people past the middle.' },
  { g: 'For Shorts', t: 'Don\'t [common action] until you see this.', why: 'Interrupts a habit in the first second.' },
  { g: 'For Shorts', t: 'Wait for the last [five seconds]. You won\'t see {topic} the same way.', why: 'Points at a payoff. It must be worth the wait.' },
  { g: 'Hinglish', t: '{topic} ke baare mein sabse badi galti? Sab yehi karte hain.', why: 'Calls out a common mistake, in the way people actually talk.' },
  { g: 'Hinglish', t: 'Agar aap {topic} shuru karne wale ho, toh pehle yeh dekh lo.', why: 'Speaks to beginners at the exact moment they need help.' },
  { g: 'Hinglish', t: 'Maine [30] din tak {topic} try kiya. Result dekh ke main khud hairaan tha.', why: 'A personal test with the result held back.' },
  { g: 'Hinglish', t: '{topic} mushkil nahi hai. Bas kisi ne sahi se samjhaya nahi.', why: 'Lifts the blame off the viewer and promises a clear explanation.' },
];
