// scripts/repo-breakdown.js
// Generates assets/repo-breakdown.svg -> a donut of Public vs Private repo counts.
// Only aggregate NUMBERS are written to the SVG. Repo names / code are never exposed.

const fs = require('fs');
const path = require('path');

const token = process.env.GH_TOKEN;
if (!token) { console.error('GH_TOKEN missing'); process.exit(1); }

async function getAllRepos() {
  const headers = {
    Authorization: `token ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'repo-breakdown-action',
  };
  let page = 1, all = [];
  while (true) {
    const res = await fetch(
      `https://api.github.com/user/repos?per_page=100&page=${page}&affiliation=owner`,
      { headers }
    );
    if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
    const data = await res.json();
    if (!data.length) break;
    all.push(...data);
    if (data.length < 100) break;
    page++;
  }
  return all;
}

function buildSVG({ pub, priv }) {
  const total = pub + priv || 1;
  const pubPct = ((pub / total) * 100).toFixed(1);
  const privPct = ((priv / total) * 100).toFixed(1);
  const cx = 110, cy = 100, r = 62;
  const C = 2 * Math.PI * r;
  const pubLen = C * (pub / total);
  const privLen = C * (priv / total);
  const BLUE = '#338ced', ORANGE = '#e76624';
  const F = 'Segoe UI, system-ui, sans-serif';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="200" viewBox="0 0 480 200" role="img" aria-label="Repositories: ${pub} public, ${priv} private">
  <rect width="480" height="200" rx="12" fill="#0d1117" stroke="#30363d"/>
  <g transform="rotate(-90 ${cx} ${cy})">
    <circle cx="${cx}" cy="${cy}" r="${r}" stroke="#21262d" stroke-width="22" fill="none"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" stroke="${BLUE}" stroke-width="22" fill="none"
      stroke-dasharray="${pubLen.toFixed(2)} ${(C - pubLen).toFixed(2)}"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" stroke="${ORANGE}" stroke-width="22" fill="none"
      stroke-dasharray="${privLen.toFixed(2)} ${(C - privLen).toFixed(2)}" stroke-dashoffset="${(-pubLen).toFixed(2)}"/>
  </g>
  <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#e6edf3" font-family="${F}" font-size="32" font-weight="700">${total}</text>
  <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#8b949e" font-family="${F}" font-size="12">repositories</text>
  <text x="230" y="52" fill="#e6edf3" font-family="${F}" font-size="16" font-weight="600">Projects Breakdown</text>
  <rect x="230" y="78" width="14" height="14" rx="3" fill="${BLUE}"/>
  <text x="254" y="90" fill="#c9d1d9" font-family="${F}" font-size="14">Public</text>
  <text x="440" y="90" text-anchor="end" fill="#e6edf3" font-family="${F}" font-size="14" font-weight="700">${pub} &#183; ${pubPct}%</text>
  <rect x="230" y="110" width="14" height="14" rx="3" fill="${ORANGE}"/>
  <text x="254" y="122" fill="#c9d1d9" font-family="${F}" font-size="14">Private</text>
  <text x="440" y="122" text-anchor="end" fill="#e6edf3" font-family="${F}" font-size="14" font-weight="700">${priv} &#183; ${privPct}%</text>
  <text x="230" y="150" fill="#484f58" font-family="${F}" font-size="11">Updated automatically</text>
</svg>`;
}

(async () => {
  const repos = await getAllRepos();
  const owned = repos.filter(r => !r.fork); // forks excluded; remove this line to include forks
  const pub = owned.filter(r => !r.private).length;
  const priv = owned.filter(r => r.private).length;
  fs.mkdirSync(path.join(process.cwd(), 'assets'), { recursive: true });
  fs.writeFileSync(path.join(process.cwd(), 'assets', 'repo-breakdown.svg'), buildSVG({ pub, priv }));
  console.log(`Public: ${pub}, Private: ${priv}`);
})();
