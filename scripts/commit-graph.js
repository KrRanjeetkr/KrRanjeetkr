// scripts/commit-graph.js
// Generates assets/commit-graph.svg -> a line graph of your commits/contributions
// per month for the last 12 months. Self-hosted & reliable (runs in GitHub Actions).

const fs = require('fs');
const path = require('path');

const token = process.env.GH_TOKEN;
if (!token) { console.error('GH_TOKEN missing'); process.exit(1); }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function getCalendar() {
  const query = `query {
    viewer {
      contributionsCollection {
        contributionCalendar {
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'commit-graph-action',
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`GraphQL ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.viewer.contributionsCollection.contributionCalendar.weeks;
}

function monthly(weeks) {
  const map = {};
  for (const w of weeks) {
    for (const d of w.contributionDays) {
      const ym = d.date.slice(0, 7);
      map[ym] = (map[ym] || 0) + d.contributionCount;
    }
  }
  const keys = Object.keys(map).sort().slice(-12);
  return {
    labels: keys.map(k => MONTHS[parseInt(k.slice(5, 7), 10) - 1]),
    vals: keys.map(k => map[k]),
    total: keys.reduce((s, k) => s + map[k], 0),
  };
}

function buildSVG({ labels, vals, total }) {
  const W = 800, H = 240, padL = 46, padR = 20, padT = 48, padB = 34;
  const plotW = W - padL - padR, plotH = H - padT - padB, baseY = padT + plotH;
  const n = vals.length || 1;
  const maxVal = Math.max(...vals, 1);
  const maxY = Math.max(50, Math.ceil(maxVal / 50) * 50);
  const ACC = '#58a6ff', F = 'Segoe UI, system-ui, sans-serif';
  const x = (i) => +(padL + (n <= 1 ? plotW / 2 : plotW * (i / (n - 1)))).toFixed(1);
  const y = (v) => +(padT + plotH * (1 - v / maxY)).toFixed(1);
  const pts = vals.map((v, i) => ({ cx: x(i), cy: y(v), v, m: labels[i] }));
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p.cx + ' ' + p.cy).join(' ');
  const area = `M${pts[0].cx} ${baseY} ` + pts.map(p => `L${p.cx} ${p.cy}`).join(' ') + ` L${pts[n - 1].cx} ${baseY} Z`;
  const gridV = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(maxY * f));

  let maxIdx = 0; vals.forEach((v, i) => { if (v > vals[maxIdx]) maxIdx = i; });
  const mp = pts[maxIdx] || { cx: 0, cy: 0, v: 0 };
  const boxY = Math.max(32, mp.cy - 26);

  const gridLines = gridV.map(gv => {
    const yy = y(gv);
    return `<line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="#21262d" stroke-width="1"/>` +
      `<text x="${padL - 8}" y="${yy + 3}" text-anchor="end" fill="#8b949e" font-family="${F}" font-size="10">${gv}</text>`;
  }).join('\n  ');

  const dots = pts.map(p => `<circle cx="${p.cx}" cy="${p.cy}" r="3.5" fill="#0d1117" stroke="${ACC}" stroke-width="2"/>`).join('\n  ');
  const mlabels = pts.map(p => `<text x="${p.cx}" y="${baseY + 18}" text-anchor="middle" fill="#8b949e" font-family="${F}" font-size="10">${p.m}</text>`).join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Commits per month over the last 12 months, ${total} total">
  <defs>
    <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${ACC}" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="${ACC}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" rx="12" fill="#0d1117" stroke="#30363d"/>
  <text x="20" y="30" fill="${ACC}" font-family="${F}" font-size="15" font-weight="600">Commit Activity — last 12 months</text>
  <text x="${W - 20}" y="30" text-anchor="end" fill="#8b949e" font-family="${F}" font-size="12">${total} contributions</text>
  ${gridLines}
  <path d="${area}" fill="url(#lineFill)"/>
  <path d="${line}" fill="none" stroke="${ACC}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
  ${dots}
  ${mlabels}
  <rect x="${(mp.cx - 22).toFixed(1)}" y="${boxY.toFixed(1)}" width="44" height="18" rx="4" fill="${ACC}"/>
  <text x="${mp.cx}" y="${(boxY + 13).toFixed(1)}" text-anchor="middle" fill="#0d1117" font-family="${F}" font-size="11" font-weight="700">${mp.v}</text>
</svg>`;
}

(async () => {
  const weeks = await getCalendar();
  const data = monthly(weeks);
  fs.mkdirSync(path.join(process.cwd(), 'assets'), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), 'assets', 'commit-graph.svg'), buildSVG(data));
  console.log(`Months: ${data.labels.join(', ')} | Total: ${data.total}`);
})();
