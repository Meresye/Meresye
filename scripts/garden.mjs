// Draws assets/garden-{dark,light}.svg: one stem per week of the last year,
// as tall as that week's contributions.
//
//   GITHUB_TOKEN=... node scripts/garden.mjs <login>
//   node scripts/garden.mjs --file days.json      [{ "date": "2026-01-31", "count": 3 }, ...]
import { readFileSync, writeFileSync } from 'node:fs';

const W = 1200, H = 210, GROUND = 176, TALLEST = 128, MARGIN = 92;
const THEMES = {
  dark:  { line: '#8b949e', stem: '#7fd1a0', gold: '#f6c244', core: '#a86a08' },
  light: { line: '#59636e', stem: '#1f7a50', gold: '#eda911', core: '#8f5a05' },
};

async function fetchDays(login) {
  const query = `query($login: String!) { user(login: $login) { contributionsCollection {
    contributionCalendar { weeks { contributionDays { date contributionCount } } } } } }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login } }),
  });
  if (!res.ok) throw new Error(`GitHub API: ${res.status} ${await res.text()}`);
  const { data, errors } = await res.json();
  if (errors || !data?.user) throw new Error(`GitHub API: ${JSON.stringify(errors ?? 'user not found')}`);
  return data.user.contributionsCollection.contributionCalendar.weeks
    .flatMap(w => w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount })));
}

// Weeks start on Sunday, like the calendar on the profile.
function toWeeks(days) {
  const weeks = new Map();
  for (const { date, count } of days) {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const key = d.toISOString().slice(0, 10);
    weeks.set(key, (weeks.get(key) ?? 0) + count);
  }
  return [...weeks].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, count]) => count);
}

const n = v => +v.toFixed(1);
const noise = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

function draw(weeks, c) {
  const step = (W - 2 * MARGIN) / (weeks.length - 1);
  const max = Math.max(...weeks, 1);
  const plants = weeks.map((count, i) => {
    const x = n(MARGIN + i * step), delay = n(.4 + i * .055);
    if (!count) return `<circle class="seed" cx="${x}" cy="${GROUND}" r="2.4"/>`;
    const h = n(16 + (TALLEST - 16) * Math.sqrt(count / max));
    const lean = n((noise(i) - .5) * Math.min(13, h * .25));
    const size = n(.55 + .6 * Math.sqrt(count / max));
    return `<g transform="translate(${x} ${GROUND})"><g class="sway" style="animation-delay:-${n(i * .23)}s">`
      + `<path class="stem" pathLength="100" style="animation-delay:${delay}s" d="M0,0C0,${n(-h * .45)} ${lean},${n(-h * .55)} ${lean},${-h}"/>`
      + `<g transform="translate(${lean} ${-h}) scale(${size})"><use class="bloom" href="#f" style="animation-delay:${n(delay + 1.7)}s"/></g></g></g>`;
  }).join('\n');
  const petals = [0, 72, 144, 216, 288].map(a => `<ellipse cy="-7.2" rx="4.9" ry="6.2" transform="rotate(${a})"/>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t">
<title id="t">A year of contributions as a garden, one stem per week</title>
<defs>
<linearGradient id="h" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0"><stop offset="0" stop-color="${c.line}" stop-opacity="0"/><stop offset=".14" stop-color="${c.line}" stop-opacity=".55"/><stop offset=".86" stop-color="${c.line}" stop-opacity=".55"/><stop offset="1" stop-color="${c.line}" stop-opacity="0"/></linearGradient>
<g id="f"><g fill="${c.gold}">${petals}</g><circle r="3.4" fill="${c.core}"/></g>
</defs>
<style>
.stem{fill:none;stroke:${c.stem};stroke-width:4;stroke-linecap:round;stroke-dasharray:100 104;animation:grow 2.4s cubic-bezier(.45,.05,.2,1) backwards}
.bloom{animation:bloom 1.6s cubic-bezier(.22,1.2,.36,1) backwards}
.sway{animation:sway 6s ease-in-out infinite alternate}
.seed{fill:${c.line}}
@keyframes grow{from{stroke-dashoffset:102;opacity:0}8%{opacity:1}to{stroke-dashoffset:0}}
@keyframes bloom{from{transform:scale(0) rotate(-70deg)}to{transform:none}}
@keyframes sway{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<path d="M0 ${GROUND}H${W}" stroke="url(#h)" stroke-width="2"/>
${plants}
</svg>
`;
}

const [arg, file] = process.argv.slice(2);
if (!arg) throw new Error('Usage: node scripts/garden.mjs <login>');
const weeks = toWeeks(arg === '--file' ? JSON.parse(readFileSync(file, 'utf8')) : await fetchDays(arg));
for (const [name, colors] of Object.entries(THEMES)) {
  writeFileSync(new URL(`../assets/garden-${name}.svg`, import.meta.url), draw(weeks, colors));
}
console.log(`${weeks.length} weeks, ${weeks.reduce((a, b) => a + b, 0)} contributions`);
