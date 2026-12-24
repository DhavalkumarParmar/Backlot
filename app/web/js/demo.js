// Sample mode: invented channels, videos, comments and work, so every tool can be tried with no key.
// Nothing here is a real channel or a real number. Dates are relative to today.
const DAY = 86400000, NOW = Date.now();
const iso = d => new Date(NOW - d * DAY).toISOString().slice(0, 19) + 'Z';
const day = d => { const x = new Date(NOW + d * DAY); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- drawn thumbnails ----------
const SKY = { night: ['#0b1238', '#1d2f7a'], dusk: ['#2a0f3f', '#e2583e'], ice: ['#0a4d68', '#7fd8e8'], sand: ['#5b1f0a', '#f0a04b'], lab: ['#0d3b2e', '#46c98b'], sun: ['#7a1203', '#ffb52e'], white: ['#dfe9ee', '#a9c3cf'], black: ['#000', '#12131c'] };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function thumb(scene, sky, words, seed) {
  const r = rng(seed), [a, b] = SKY[sky], dark = sky !== 'white', id = 'g';
  const stars = dark && sky !== 'lab' ? Array.from({ length: 46 }, () => `<circle cx="${(r() * 640) | 0}" cy="${(r() * 300) | 0}" r="${(r() * 1.6 + 0.4).toFixed(1)}" fill="#fff" opacity="${(r() * 0.7 + 0.2).toFixed(2)}"/>`).join('') : '';
  const ball = (x, y, R, c1, c2, extra = '') => `<defs><radialGradient id="p${x}" cx=".32" cy=".3" r=".85"><stop offset="0" stop-color="${c1}"/><stop offset=".62" stop-color="${c2}"/><stop offset="1" stop-color="#05060f"/></radialGradient><clipPath id="c${x}"><circle cx="${x}" cy="${y}" r="${R}"/></clipPath></defs><circle cx="${x}" cy="${y}" r="${R}" fill="url(#p${x})"/><g clip-path="url(#c${x})">${extra}</g>`;
  const bands = (x, y, R, c) => [-0.55, -0.2, 0.12, 0.5].map((k, i) => `<ellipse cx="${x}" cy="${y + R * k}" rx="${R * 1.1}" ry="${R * (0.07 + (i % 2) * 0.05)}" fill="${c}" opacity=".35"/>`).join('');
  const craters = (x, y, R) => Array.from({ length: 12 }, () => { const q = r() * R * 0.16 + 5, cx = x + (r() - 0.6) * R * 1.4, cy = y + (r() - 0.5) * R * 1.6; return `<circle cx="${cx}" cy="${cy}" r="${q}" fill="#000" opacity=".2"/><circle cx="${cx + 2}" cy="${cy + 2}" r="${q * 0.8}" fill="#fff" opacity=".12"/>`; }).join('');
  const S = {
    planet: () => ball(470, 190, 150, '#ffd9a0', '#c4622d', bands(470, 190, 150, '#7a2c12')),
    ring: () => `<g transform="rotate(-16 460 185)"><path d="M225 185a235 52 0 01470 0" fill="none" stroke="#e9d3a6" stroke-width="20" opacity=".55"/></g>${ball(460, 185, 112, '#fff0c9', '#c99a55', bands(460, 185, 112, '#8a5f2b'))}<g transform="rotate(-16 460 185)"><path d="M225 185a235 52 0 00470 0" fill="none" stroke="#f3e2bd" stroke-width="20"/><path d="M247 185a213 44 0 00426 0" fill="none" stroke="#8a6a3a" stroke-width="5"/></g>`,
    moon: () => ball(480, 180, 145, '#fdfdf6', '#a9adb3', craters(480, 180, 145)),
    earth: () => ball(470, 210, 160, '#9fe3ff', '#1666b8', '<path d="M380 120q60-40 90 10t60 20-30 60-90 10-60-60zM470 270q50-20 80 20t-50 60-60-40z" fill="#3f9b57" opacity=".85"/><path d="M340 180q90-30 180 0M360 260q100 20 220-10" stroke="#fff" stroke-width="12" opacity=".55" fill="none" stroke-linecap="round"/>'),
    hole: () => `<defs><radialGradient id="h"><stop offset=".45" stop-color="#000"/><stop offset=".5" stop-color="#fff4c9"/><stop offset=".62" stop-color="#ff8a1f"/><stop offset="1" stop-color="#ff3d00" stop-opacity="0"/></radialGradient></defs><circle cx="460" cy="180" r="185" fill="url(#h)"/><ellipse cx="460" cy="192" rx="225" ry="24" fill="#ffd27a"/><ellipse cx="460" cy="188" rx="225" ry="9" fill="#fff8e0"/><path d="M378 184a82 82 0 01164 0z" fill="#000"/>`,
    star: () => `<defs><radialGradient id="s"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#ffe27a"/><stop offset=".62" stop-color="#ff9417"/><stop offset="1" stop-color="#ff4d00" stop-opacity="0"/></radialGradient></defs><circle cx="480" cy="190" r="215" fill="url(#s)"/>`,
    scope: () => `<path d="M300 372L640 372 640 330Q470 296 300 344z" fill="#070d1f"/><g transform="rotate(-34 470 200)"><rect x="350" y="165" width="230" height="66" rx="8" fill="#e8edf2"/><rect x="350" y="200" width="230" height="31" rx="8" fill="#a8b4c0"/><rect x="566" y="155" width="34" height="86" rx="6" fill="#2b3440"/><rect x="318" y="182" width="38" height="32" rx="4" fill="#2b3440"/></g><path d="M455 238L405 356M470 238L475 356M482 236L545 352" stroke="#c7a06a" stroke-width="11" stroke-linecap="round"/>`,
    flame: () => `<path d="M480 40Q590 150 560 250 540 340 470 342 385 336 378 250 376 196 425 158 430 200 452 206 440 110 480 40z" fill="#ff7a18"/><path d="M482 150Q540 220 520 280 505 330 468 330 420 326 418 276 420 240 446 220 452 246 464 246 458 200 482 150z" fill="#ffe08a"/>`,
    beaker: () => `<path d="M425 60h90v110l75 150q8 28-22 28H372q-30 0-22-28l75-150z" fill="#eafcf4" opacity=".28"/><path d="M400 230h140l46 92q6 20-16 20H370q-22 0-16-20z" fill="#ff4fa0"/><path d="M400 230h140l12 24H388z" fill="#ff9acb"/><path d="M425 60h90v110l75 150q8 28-22 28H372q-30 0-22-28l75-150z" fill="none" stroke="#fff" stroke-width="7"/><path d="M412 60h116" stroke="#fff" stroke-width="12" stroke-linecap="round"/><circle cx="450" cy="285" r="11" fill="#fff" opacity=".6"/><circle cx="500" cy="305" r="7" fill="#fff" opacity=".6"/>`,
    atom: () => `<g fill="none" stroke="#eafff4" stroke-width="7"><ellipse cx="470" cy="185" rx="160" ry="58"/><ellipse cx="470" cy="185" rx="160" ry="58" transform="rotate(60 470 185)"/><ellipse cx="470" cy="185" rx="160" ry="58" transform="rotate(-60 470 185)"/></g><circle cx="470" cy="185" r="34" fill="#ffd23f"/><circle cx="630" cy="185" r="13" fill="#ff4f6d"/><circle cx="390" cy="46" r="13" fill="#ff4f6d"/><circle cx="390" cy="324" r="13" fill="#ff4f6d"/>`,
    drop: () => `<path d="M470 40Q580 180 580 248a110 104 0 01-220 0Q360 180 470 40z" fill="#2ba7e8"/><path d="M400 250a70 66 0 0052 62" stroke="#d8f4ff" stroke-width="14" fill="none" stroke-linecap="round"/>`,
    rocket: () => `<g transform="rotate(28 470 190)"><path d="M470 30Q525 90 525 170v90H415v-90Q415 90 470 30z" fill="#f4f6f8"/><path d="M470 30Q525 90 525 170v90h-55z" fill="#c3ccd6"/><circle cx="470" cy="150" r="26" fill="#1666b8" stroke="#2b3440" stroke-width="7"/><path d="M415 200l-42 78h42zM525 200l42 78h-42z" fill="#e0312f"/><path d="M430 262h80l-40 120z" fill="#ffb52e"/><path d="M448 262h44l-22 66z" fill="#fff3c4"/></g>`,
  };
  const lines = words.toUpperCase().split('/'), fs = lines.length > 2 ? 72 : Math.min(98, 700 / Math.max(...lines.map(l => l.length)));
  const y0 = 188 - (lines.length - 1) * fs * 0.48;
  const txt = lines.map((l, i) => `<text x="30" y="${y0 + i * fs * 1.0 + fs * 0.3}" font-size="${fs}" font-family="Anton,Impact,'Arial Black','Helvetica Neue',sans-serif" font-weight="900" fill="${i === lines.length - 1 && lines.length > 1 ? '#ffe14a' : dark ? '#fff' : '#101418'}" stroke="${dark ? '#000' : '#fff'}" stroke-width="${dark ? 9 : 6}" paint-order="stroke" stroke-linejoin="round">${esc(l)}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360"><defs><linearGradient id="${id}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="640" height="360" fill="url(#${id})"/>${stars}${S[scene]()}${txt}</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}
const avatar = (c, l) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="${c}"/><text x="40" y="54" font-size="38" font-family="Arial,sans-serif" font-weight="800" fill="#fff" text-anchor="middle">${l}</text></svg>`);

// title | thumbnail words | scene | sky | how many times the channel's usual (blank = ordinary)
const CH = [
  { id: 'UCsample_orbit_notes____', handle: '@orbitnotes', title: 'Orbit Notes', subs: 412000, base: 186000, gap: 6.2, color: '#1d2f7a', L: 'O', mins: [9, 17], list: `What a black hole does to a clock|TIME/STOPS|hole|black|6.8
Why Saturn is losing its rings|GOING/GONE|ring|night|3.4
The planet that rains glass|GLASS/RAIN|planet|ice|4.1
How far have our radio signals really gone?|HOW/FAR?|earth|night|
Why every planet orbits in the same direction|SAME/WAY|planet|dusk|
The loneliest place we have ever measured|EMPTY|star|black|2.2
What happens if you fall into Jupiter|NO/BOTTOM|planet|sand|5.2
Why the night sky isn't full of light|WHY/DARK?|star|night|
How we weigh a star without touching it|WEIGH/THIS|star|dusk|
The moon is moving away. Here's how fast|LEAVING|moon|night|1.7
What a black hole sounds like|LISTEN|hole|dusk|2.9
Why space smells like burnt metal|SMELLS?|rocket|night|
The mission that landed on the wrong side|WRONG/SIDE|moon|dusk|1.4
Can a planet exist without a star?|NO SUN|planet|black|
How Voyager still talks to us|STILL/ALIVE|rocket|black|2.1
Why Venus spins backwards|BACKWARDS|planet|sun|
7 distances that break your brain|TOO/FAR|earth|black|1.8
The rule that decides where life can start|JUST/RIGHT|earth|ice|
How to see the edge of the galaxy tonight|LOOK/UP|star|night|
Why Mars has two different halves|TWO/HALVES|planet|sand|
The star that shouldn't exist|IMPOSSIBLE|star|black|2.4
What if the sun was half the size?|HALF|star|sand|
Why comets have two tails|TWO/TAILS|star|ice|
The quietest place in the solar system|SILENCE|moon|black|
How long would you last on each planet?|SECONDS|planet|dusk|3.1
Why we stopped going to the moon|WHY WE/STOPPED|moon|sand|1.6` },
  { id: 'UCsample_small_telescope', handle: '@smalltelescope', title: 'Small Telescope', subs: 38400, base: 14200, gap: 7.5, color: '#0a4d68', L: 'S', mins: [8, 15], list: `I photographed Saturn with a $90 telescope|$90/SATURN|ring|night|9.4
5 telescope mistakes I made in my first year|5/MISTAKES|scope|dusk|3.6
Your first night with a telescope|FIRST/NIGHT|scope|night|2.3
Binoculars vs telescope: what beginners should buy|VS|scope|ice|2.8
How to find Jupiter in 60 seconds|60/SECONDS|planet|night|1.9
My new eyepiece arrived|NEW/GEAR|scope|white|0.4
What you can really see from a city|CITY/SKY|scope|sand|4.4
Setting up in the garden|SET UP|scope|night|0.5
Shooting the moon with your phone|JUST A/PHONE|moon|night|3.2
Why your telescope looks blurry|BLURRY?|moon|white|2.6
A quiet night with Orion|ORION|star|night|0.7
Cheap vs expensive telescope: can you tell?|CHEAP/OR NOT|scope|dusk|5.1
Channel update and plans|UPDATE|scope|white|0.3
How to read a star map|STAR/MAP|star|ice|
Seeing Mars at its closest|MARS/CLOSE|planet|sand|1.5
The best beginner targets this winter|WINTER/LIST|star|night|1.3
I tried stargazing for 30 days|30/DAYS|moon|dusk|2.7
Cleaning a telescope lens safely|DON'T/WIPE|scope|white|
Meteor shower live notes|LIVE|star|night|0.6
How dark is your sky? A simple test|HOW/DARK?|star|black|1.4
Tripod upgrade for under $40|STEADY|scope|sand|0.8
What the full moon hides|TOO/BRIGHT|moon|black|
Three galaxies you can see without a telescope|NO/GEAR|star|dusk|2.5
Telescope terms explained simply|WORDS|scope|ice|` },
  { id: 'UCsample_kitchen_physics', handle: '@kitchenphysics', title: 'Kitchen Physics', subs: 1240000, base: 540000, gap: 9, color: '#c4412d', L: 'K', mins: [7, 14], list: `Why water jumps on a hot pan|IT/JUMPS|drop|sun|4.6
I boiled water without any heat|NO/HEAT|drop|ice|3.8
The microwave experiment nobody should repeat|DON'T|flame|black|2.7
How salt melts ice when it isn't hot|SALT/TRICK|drop|ice|1.6
Why toast always lands butter side down|WHY?|flame|sand|2.2
The physics of a perfect egg|PERFECT|beaker|sun|1.3
Can you cool a room with an open fridge?|OPEN/FRIDGE|drop|white|3.3
Why metal feels colder than wood|SAME/TEMP|flame|ice|1.9
I tested 6 ways to stop onions making you cry|6/TESTS|beaker|lab|1.2
Hot water freezes first. Or does it?|FASTER?|drop|dusk|2.9
How a pressure cooker cheats time|CHEAT|flame|sand|
Why honey never spoils|3000/YEARS|beaker|sand|2.1
What fire looks like in slow motion|SLOW/FIRE|flame|black|1.4
The strongest shape in your kitchen|STRONG|atom|white|
Why ice cracks in your drink|CRACK|drop|night|
Making a candle flame bend|BEND/IT|flame|night|1.5
How thin can you slice an onion?|THIN|beaker|white|
Is your oven lying to you?|LIAR|flame|dusk|2.4
Why bubbles are always round|ROUND|drop|lab|
The sound of water at different temperatures|HEAR/HEAT|drop|sun|1.8` },
  { id: 'UCsample_deep_field_dly', handle: '@deepfielddaily', title: 'Deep Field Daily', subs: 96500, base: 41000, gap: 3.4, color: '#5b2a86', L: 'D', mins: [5, 11], list: `The first image of a star being born|BORN|star|dusk|3.9
New planet found in the wrong place|WRONG/PLACE|planet|ice|2.6
This week in space: three launches|3/LAUNCHES|rocket|night|0.7
Telescope images explained: what's real colour?|REAL/COLOUR?|star|night|4.8
A black hole just switched on|IT/WOKE UP|hole|black|7.2
Rocket reuse, by the numbers|REUSE|rocket|white|0.8
The asteroid that came closer than the moon|TOO/CLOSE|moon|dusk|3.0
This week in space: a delay and a surprise|DELAY|rocket|dusk|0.6
Water found on a very hot world|WATER?|planet|sun|1.7
What the new moon lander will do first|LANDER|moon|white|1.1
This week in space: moon season|MOON/SEASON|moon|night|0.7
Why this galaxy has no dark matter|MISSING|star|black|2.3
The oldest light, mapped again|OLDEST|star|sand|1.2
How a telescope unfolds in space|UNFOLD|rocket|ice|1.6
This week in space: solar storms|STORMS|star|sun|0.9
A planet with a day longer than its year|LONG/DAY|planet|dusk|1.9
The strange signal, solved|SOLVED|atom|night|2.8
Inside the coldest lab in orbit|COLDEST|atom|ice|1.3
This week in space: farewell to a probe|GOODBYE|rocket|black|1.0
Why astronomers changed their minds about Titan|TITAN|planet|sand|
Two stars, one orbit|TWO/STARS|star|dusk|
The rock that came from outside|VISITOR|moon|black|2.2`,
    shorts: `How big is the sun, really?|HOW BIG?|star|black|3.4
A black hole in 30 seconds|30 SEC|hole|black|5.6
Jupiter's storm vs Earth|STORM|planet|sand|1.8
Why astronauts float|FLOAT|rocket|night|2.0
One day on Venus|1 DAY|planet|sun|
The moon, up close|CLOSER|moon|night|0.8
Saturn through a real telescope|REAL|ring|night|4.2
This is what silence looks like|SILENCE|star|night|
Fastest thing ever built|FASTEST|rocket|dusk|1.6
How far is the moon? Watch|THIS FAR|moon|black|2.5
Stars you can name tonight|3 STARS|star|dusk|0.7
Mars has blue sunsets|BLUE|planet|ice|1.9` },
  { id: 'UCsample_half_life_lab__', handle: '@halflifelab', title: 'Half-Life Lab', subs: 214000, base: 88000, gap: 8.4, color: '#0d6b4a', L: 'H', mins: [11, 22], list: `The metal that melts in your hand|MELTS/HERE|beaker|lab|4.3
Why this rock has been warm for a billion years|STILL/WARM|atom|sand|2.6
Bananas are radioactive. How many is too many?|TOO/MANY?|atom|sun|5.5
The most expensive drop of liquid on Earth|$27M/DROP|drop|black|3.7
How smoke detectors hide a secret|IT'S IN/YOUR HOME|atom|night|2.9
I made ink that disappears|GONE|beaker|white|1.4
What glowing paint did to its painters|GLOWED|atom|black|3.2
Why gold doesn't rust|NEVER|atom|sand|1.2
The colour that was once worth a kingdom|ROYAL|beaker|dusk|1.7
Testing water from 5 cities|5/CITIES|drop|ice|1.1
How matches actually light|STRIKE|flame|dusk|1.5
The element we can't make enough of|RUNNING/OUT|atom|ice|2.0
Is anything truly empty?|EMPTY?|atom|black|
What happens to a battery at −40°|−40°|beaker|ice|1.3
The reaction that built the modern world|ONE/REACTION|beaker|lab|1.9
Why some metals explode in water|BOOM|drop|sun|3.0
How we date a bone|HOW/OLD?|atom|sand|
A plant that eats metal|EATS/METAL|beaker|lab|1.8` },
];
const videos = {};
CH.forEach((c, ci) => {
  const r = rng(ci * 977 + 11), out = [];
  const make = (line, i, short) => {
    const [title, w, scene, sky, x] = line.split('|');
    const age = short ? 2.3 + i * 5.1 + r() * 2 : (ci === 3 ? 3 : 2) + i * c.gap + r() * 2, m = x ? +x : 0.75 + r() * 0.55;
    const settle = age < 7 ? 0.35 + age / 11 : 1, views = Math.round(c.base * (short ? 0.7 : 1) * m * (0.9 + r() * 0.2) * settle);
    const d = new Date(NOW - age * DAY); d.setHours([9, 13, 17, 18, 20][(r() * 5) | 0], (r() * 60) | 0);
    return { id: `s${ci}${short ? 'x' : 'v'}${String(i).padStart(2, '0')}sample`, title, channel_id: c.id, channel_title: c.title, channel_subs: c.subs, published: d.toISOString().slice(0, 19) + 'Z',
      duration: short ? 18 + (r() * 40 | 0) : Math.round((c.mins[0] + r() * (c.mins[1] - c.mins[0])) * 60), views, likes: Math.round(views * (0.032 + r() * 0.03)), comments: Math.round(views * (0.0016 + r() * 0.003)),
      tags: [...new Set(title.toLowerCase().match(/[a-z]{4,}/g))].slice(0, 6).concat('science'), format: short ? 'short' : 'long', thumb: thumb(scene, sky, w, ci * 100 + i + (short ? 50 : 0)) };
  };
  c.list.split('\n').forEach((l, i) => out.push(make(l, i, false)));
  c.shorts?.split('\n').forEach((l, i) => out.push(make(l, i, true)));
  videos[c.id] = out.sort((a, b) => b.published.localeCompare(a.published));
  c.info = { id: c.id, title: c.title, handle: c.handle, subs: c.subs, thumb: avatar(c.color, c.L), video_count: out.length, views: out.reduce((a, v) => a + v.views, 0) };
});
export const channels = CH.map(c => c.info);
const find = t => { const s = (t || '').toLowerCase().replace(/[^a-z]/g, ''); return CH.find(c => s && (c.id.toLowerCase().replace(/[^a-z]/g, '') === s || s.includes(c.handle.slice(1)))) || CH[1]; };
const dataset = c => ({ channel: { ...c.info }, videos: videos[c.id].map(v => ({ ...v })), approx: false, fetched_at: NOW / 1000 });

const KW = `telescope for beginners|100|71|88|41|3900
best telescope under 200|91|76|82|33|2700
how to use a telescope|84|69|74|38|1500
telescope saturn view|79|78|80|24|2300
smart telescope|77|58|83|66|3000
telescope vs binoculars|66|73|70|27|980
telescope for moon photography|61|74|72|26|1200
how does a telescope work|60|52|64|63|520
telescope setup|55|61|58|38|290
telescope eyepiece explained|48|67|59|24|320
telescope mount types|42|55|47|37|100
telescope from city|40|72|63|18|480
telescope mistakes|37|70|60|19|360
is a cheap telescope worth it|35|75|68|17|780
telescope collimation|33|49|46|46|96
telescope astrophotography with phone|31|73|66|20|640
what can you see with a 70mm telescope|29|71|61|18|400
telescope unboxing|27|38|44|66|80
why is my telescope blurry|24|69|56|12|250
telescope filters|22|50|42|39|62
how to find planets with a telescope|21|68|57|21|270
telescope live saturn|18|46|49|58|130`.split('\n').map((l, i) => { const [keyword, popularity, opportunity, demand, competition, vpd] = l.split('|'); return { keyword, popularity: +popularity, words: keyword.split(' ').length, seen: 6 - (i / 4 | 0), best_rank: 1 + i % 9, s: { opportunity: +opportunity, demand: +demand, competition: +competition, vpd: +vpd } }; });

const COMMENTS = `Can you make a video on choosing the first eyepiece? There are so many numbers and nobody explains them|412|18
At 3:42 when Saturn came into focus I actually gasped|389|9
How do you keep it steady? Mine shakes every time I touch it|240|22
Please do a part 2 with Jupiter|233|6
Best beginner telescope video on this platform, thank you|221|2
I bought the same one and everything is blurry, I don't understand what I'm doing wrong|198|31
Would love to see this from a city balcony, not everyone has a dark garden|187|14
What phone did you use for the photo at 6:15?|160|11
You explain it like a friend would. Subscribed|151|1
Can you compare this with a pair of good binoculars?|149|12
Does it work with glasses on?|133|8
3:42 is the reason I'm buying a telescope|120|3
I'm stuck at the finder scope, mine never lines up with the main tube|112|19
Please make a video about what to see each month|108|7
Is $90 really enough or will I want to upgrade in a month?|104|15
Loved the honest part about what it looks like through the lens versus the photo|96|0
Can you explain magnification? The box says 300x and that seems wrong|93|10
Why does the planet keep drifting out of view?|88|13
My daughter and I tried this tonight and we saw the rings. Thank you so much|86|4
The setup part was too fast for me, had to pause every five seconds|71|5
Could you do a video on photographing the moon with a phone?|69|4
Kya yeh telescope India mein milta hai?|66|9
What time of year is Saturn visible?|62|6
Next video on nebulas please|58|1
I can't find anything except the moon, so frustrating|55|8
How long did it take to get that shot?|49|2
Would you recommend this for a 10 year old?|47|6
The blurry part at 6:15 turned out to be my problem too, needed to let it cool down|44|3
Great video as always|41|0
Can you show how you stacked the photos?|39|5
Finder scope alignment is so confusing, please cover it slowly|37|2
Is the tripod included?|33|3
Amazing work with cheap gear|31|0
I would love to see Mars next|28|1
Eyepiece numbers still make no sense to me|26|4
Does light pollution matter for planets?|25|5
Underrated channel|22|0
Aap hindi mein bhi video banao please|21|2
What app do you use to find the planets?|19|4
Mine arrived with a scratched mirror, is that a problem?|17|3
The music is a bit loud over your voice at 1:08|15|1
Do you need to collimate this one?|12|2
Finally someone shows the real view|11|0
Waiting for the Jupiter episode|10|0
Which eyepiece came in the box?|9|1
Thank you, clear and calm|7|0
Is it hard to follow Saturn by hand?|6|1
More cheap gear tests please|5|0`.split('\n').map((l, i) => { const [text, likes, replies] = l.split('|'); return { id: 'c' + i, text, likes: +likes, replies: +replies, published: iso(20 - i % 19) }; });

export function run(kind, p) {
  if (kind === 'channel') return dataset(find(p.channel));
  if (kind === 'outliers') {
    const win = p.window_days || 1e6, all = CH.flatMap(c => videos[c.id].filter(v => (NOW - Date.parse(v.published)) / DAY <= win && (p.duration === 'any' || !p.duration || (p.duration === 'short') === (v.format === 'short'))).map(v => ({ ...v })));
    return { query: p.query, videos: all, pool: CH.flatMap(c => videos[c.id]) };
  }
  if (kind === 'ideas') return { ideas: KW.map(({ s, ...k }) => ({ ...k })) };
  if (kind === 'analyze') return { analyses: p.keywords.map((k, i) => { const s = KW.find(x => x.keyword === k)?.s || { opportunity: 50, demand: 50, competition: 50, vpd: 100 }; const vs = [...videos[CH[1].id], ...videos[CH[3].id]].filter((_, j) => (j + i) % 4 === 0).slice(0, 8);
    return { keyword: k, ...s, inputs: { median_views_top20: s.vpd * 90, median_views_per_day_top20: s.vpd, median_subs_top20: s.competition ** 3, uploads_last_90d_in_top50: (s.competition / 3) | 0, results_checked: 50, small_channels_with_10k_views_in_top20: (12 - s.competition / 8) | 0 }, videos: vs.map(v => ({ ...v, vpd: Math.round(v.views / 60) })) }; }) };
  if (kind === 'video') {
    const c = CH.find(c => videos[c.id].some(v => p.video.includes(v.id))) || CH[1], v = videos[c.id].find(v => p.video.includes(v.id)) || videos[c.id].find(v => v.title.includes('$90'));
    return { ...dataset(c), video: { ...v, description: 'I pointed the cheapest telescope I could find at Saturn and took the photo with an old phone.\n\n0:00 The $90 telescope\n1:08 What comes in the box\n2:30 Finding Saturn\n3:42 First look at the rings\n5:10 Taking the photo\n6:15 Why mine was blurry\n8:20 Is it worth it?\n\nStar map I use: https://example.com/star-map\n\n#telescope #saturn #astronomy' } };
  }
  if (kind === 'comments') return { video: { ...videos[CH[1].id].find(v => v.title.includes('$90')) }, comments: COMMENTS.map(c => ({ ...c })) };
}

/** A made-up YouTube Studio export for the Small Telescope channel. */
export function studioCSV() {
  const r = rng(77), rows = videos[CH[1].id].map((v, i) => {
    const bad = /arrived|update|garden|Tripod|quiet/i.test(v.title), imp = Math.round(v.views * (bad ? 24 : 13 + r() * 7)), ctr = Math.max(1.6, v.views * 0.74 / imp * 100 * (0.8 + r() * 0.5)), avp = Math.min(72, 38 + r() * 22 - v.duration / 90 + (/map|terms|lens|winter|dark/i.test(v.title) ? 14 : 0) - (/mistakes|cheap/i.test(v.title) ? 9 : 0));
    const avd = v.duration * avp / 100, mmss = s => `0:${String(s / 60 | 0).padStart(2, '0')}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    return [v.id, `"${v.title.replace(/"/g, '""')}"`, `"${new Date(v.published).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}"`, v.duration, v.views, (v.views * avd / 3600).toFixed(1), Math.round(v.views * (0.004 + r() * 0.012)), (v.views * (0.0018 + r() * 0.0022)).toFixed(2), imp, ctr.toFixed(2), mmss(avd), avp.toFixed(1)].join(',');
  });
  return ['Content,Video title,Video publish time,Duration,Views,Watch time (hours),Subscribers,Estimated revenue (USD),Impressions,Impressions click-through rate (%),Average view duration,Average percentage viewed (%)', ...rows].join('\n');
}

// ---------- sample work ----------
const T = videos[CH[1].id], ref = (v, x) => ({ id: v.id, title: v.title, thumb: v.thumb, channel: v.channel_title, outlier: x, format: v.format });
const hole = videos[CH[3].id].find(v => /switched on/.test(v.title)), city = T.find(v => /city/.test(v.title)), phone = T.find(v => /phone/.test(v.title));
export const workspace = {
  ideas: [
    { id: 'i1', title: 'Telescope eyepieces, explained with a coffee cup', stage: 'script', format: 'long', due: day(4), notes: 'The most asked question in the comments. Keep numbers off screen until minute two.', demand: 5, fit: 5, ease: 4, done: [0], scriptId: 'sc1', created: NOW - 6 * DAY },
    { id: 'i2', title: 'Can you see Saturn from a city balcony?', stage: 'idea', format: 'long', due: day(18), notes: 'Follow-up to the city video, which did over 4× the usual.', demand: 5, fit: 5, ease: 3, done: [], ref: ref(city, 4.4), created: NOW - 2 * DAY },
    { id: 'i3', title: 'Black hole wakes up: what amateurs can see', stage: 'idea', format: 'long', due: '', notes: '', demand: 4, fit: 3, ease: 2, done: [], ref: ref(hole, 7.2), created: NOW - DAY },
    { id: 'i4', title: 'Shooting Jupiter with a phone', stage: 'film', format: 'long', due: day(9), notes: 'Clear nights only. Check the forecast on Thursday.', demand: 4, fit: 5, ease: 3, done: [0, 1], ref: ref(phone, 3.2), created: NOW - 9 * DAY },
    { id: 'i5', title: 'Stop shaking your telescope', stage: 'edit', format: 'short', due: day(1), notes: '', demand: 4, fit: 4, ease: 5, done: [0, 1, 2], created: NOW - 11 * DAY },
    { id: 'i6', title: 'Why your telescope drifts', stage: 'ready', format: 'short', due: day(2), notes: '', demand: 3, fit: 4, ease: 5, done: [0, 1, 2, 3, 5], created: NOW - 14 * DAY },
    { id: 'i7', title: 'What to look at in January', stage: 'idea', format: 'long', due: day(12), notes: 'Make it a monthly series if this one works.', demand: 4, fit: 5, ease: 4, done: [], created: NOW - 3 * DAY },
    { id: 'i8', title: T[0].title, stage: 'done', format: 'long', due: day(-2), notes: '', demand: 5, fit: 5, ease: 3, done: [0, 1, 2, 3, 4, 5, 6, 7], ref: ref(T[0], null), created: NOW - 24 * DAY },
  ],
  scripts: [{ id: 'sc1', title: 'Telescope eyepieces, explained with a coffee cup', wpm: 150, format: 'long', updated: NOW - DAY, text: `# Hook
The box says 300 times magnification. That number is the reason your telescope looks terrible.
[box label, tight close-up]
Give me a coffee cup and two minutes, and you'll know which eyepiece to buy, and which three to ignore.
[coffee cup lands on the table]

# The coffee cup
Your telescope is a bucket for light. A wider bucket catches more.
[pouring water into two cups]
The eyepiece doesn't catch anything. It only decides how thin you spread what you've already got.
[same water, poured onto a small plate, then a huge tray]
Spread it too thin and Saturn turns into a grey smudge. That's what 300 times is doing to you.

# The two numbers
There's a number on the eyepiece. It's in millimetres. Big number, wide view. Small number, close view.
[25 mm and 10 mm side by side]
Now divide. Your telescope's length, over that number. That's your magnification.
[700 ÷ 25 = 28 on screen]
So here's the question I get every week. How far can you push it before the picture falls apart?

# The honest limit
Double the width of your telescope in millimetres. That's the limit. Not the box. Not the advert.
[70 mm telescope, 140× on screen]
And on most nights, the air over your house will stop you long before that. I tested this over five nights, from the same spot, with the same eyepiece, and the picture I got on the calmest night was better at half the magnification than anything I managed when it was windy.

# What to buy
If you own the 25 that came in the box, keep it. Use it first, every time.
[25 mm in hand]
Then buy one more, around 10. That's it. You don't need the set of eight.
[set of eight, crossed out]

# Next step
Now you know what to put in it, you need something to point it at. This video finds you Saturn in about a minute, and I'll see you there.
[end screen: How to find Jupiter in 60 seconds]` }],
  titles: { topic: 'stargazing', keyword: 'telescope', list: ['Telescope eyepieces, explained with a coffee cup', 'The number on your telescope box is lying', 'Which telescope eyepiece should you buy first?', 'My amazing telescope eyepiece video'] },
  describe: { intro: 'The 300× on the box is why your telescope looks blurry. Here\'s how to pick the right eyepiece, using a coffee cup.', body: 'You\'ll learn what the two numbers mean, how far you can push magnification, and the only two eyepieces a beginner needs.', chapters: '0:00 The 300× problem\n0:14 Your telescope is a bucket\n0:32 The two numbers\n0:51 The honest limit\n1:18 What to buy\n1:32 Find Saturn next', links: [{ label: 'Star map I use', url: 'https://example.com/star-map' }], blocks: [{ name: 'About', text: 'I test cheap astronomy gear so you don\'t have to. New video every week.', on: true }], hashtags: 'telescope astronomy stargazing', tags: 'telescope eyepiece, telescope for beginners, telescope magnification, 25mm eyepiece, 10mm eyepiece, astronomy', utm: false },
  thumbs: [['BOX/LIES', 'scope', 'night'], ['WHICH/ONE?', 'scope', 'sand']].map(([w, s, k], i) => ({ id: 's' + i, name: `Version ${'AB'[i]}`, src: thumb(s, k, w, 900 + i), w: 1280, h: 720, title: '' })),
  watch: CH.filter((_, i) => i !== 1).map(c => ({ id: c.id, title: c.title, handle: c.handle, thumb: c.info.thumb })),
  goals: { rule: 'now', logs: { subs: [[-84, 31900], [-70, 32700], [-56, 33850], [-42, 35100], [-28, 36300], [-14, 37500], [0, 38400]].map(([d, value]) => ({ date: day(d), value })), hours: [[-84, 2950], [-56, 3240], [-28, 3520], [0, 3810]].map(([d, value]) => ({ date: day(d), value })), shorts: [[-28, 410000], [0, 520000]].map(([d, value]) => ({ date: day(d), value })) }, custom: { name: 'Subscribers', key: 'subs', target: 50000 } },
};
