import { writeFileSync, readFileSync } from 'node:fs';
import { paymentWalkthrough } from '../src/core/walkthrough.js';

const steps = paymentWalkthrough();
const labels = ['Agent submission', 'Webhook fixed', 'Peer approval', 'Policy revised', 'Code rechecked', 'Review renewed'];
// Wide editorial figures. All six outcomes and policy versions come from the engine.
const paper = '#faf8f2', ink = '#272622', muted = '#625e56', accent = '#b34118';
const tint = '#fce6d7', rule = '#c9c4b9';
// Tabler line icons, used under the MIT license in ICONS-LICENSE.txt.
const icons = [
  "<path d=\"M6 6a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2l0 -4\" /> <path d=\"M12 2v2\" /> <path d=\"M9 12v9\" /> <path d=\"M15 12v9\" /> <path d=\"M5 16l4 -2\" /> <path d=\"M15 14l4 2\" /> <path d=\"M9 18h6\" /> <path d=\"M10 8v.01\" /> <path d=\"M14 8v.01\" />",
  "<path d=\"M5 7l5 5l-5 5\" /> <path d=\"M12 19l7 0\" />",
  "<path d=\"M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0\" /> <path d=\"M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\" />",
  "<path d=\"M14 3v4a1 1 0 0 0 1 1h4\" /> <path d=\"M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2\" />",
  "<path d=\"M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\" /> <path d=\"M21 21l-6 -6\" />",
  "<path d=\"M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" /> <path d=\"M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\" /> <path d=\"M16 3.13a4 4 0 0 1 0 7.75\" /> <path d=\"M21 21v-2a4 4 0 0 0 -3 -3.85\" />"
];
const captions = ['Raw card in log', 'Review needed', 'Tests confirmed', 'Review expired', 'Awaiting review', 'Tests confirmed'];
const names = ['Submission', 'Code fixed', 'Peer review', 'Policy edit', 'Recheck', 'New approval'];

function figure(id, height, title, description, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 ${height}" role="img" aria-labelledby="${id}-title ${id}-desc" font-family="Segoe UI, Arial, sans-serif" fill="${ink}">
  <title id="${id}-title">${title}</title>
  <desc id="${id}-desc">${description}</desc>
  <rect width="1120" height="${height}" fill="${paper}"/>
  ${body}
</svg>`.replace(/[ \t]+$/gm, '');
}

function heading(number, subject, title) {
  return `<text x="32" y="40" font-size="15" font-weight="600" letter-spacing="2">FIG. ${number}   /   ${subject}</text>
  <text x="1088" y="40" font-size="16" text-anchor="end" fill="${muted}">VeriGate</text>
  <path d="M32 56H1088" stroke="${rule}"/>
  <text x="32" y="112" font-size="42" font-family="Georgia,serif">${title}</text>`;
}

const stages = steps.map(({ gate, version }, i) => {
  const focal = i === 3;
  const color = focal ? accent : ink;
  const cx = 120 + 176 * i;
  return `<g class="step" data-step="${i}" text-anchor="middle">
    <rect x="${cx-88}" y="208" width="176" height="48" fill="${focal ? tint : i%2 ? '#e5e1d9' : '#eeebe4'}"/>
    ${focal ? '<path d="M560 208H736 M560 256H736" stroke="'+accent+'"/>' : ''}
    <text x="${cx}" y="164" font-size="16" font-weight="600" letter-spacing="2" fill="${color}">0${i+1}</text>
    <path d="M${cx} 176V196" stroke="${focal ? accent : rule}"/>
    <circle class="tile" cx="${cx}" cy="232" r="36" stroke="${color}" stroke-width="1.5" fill="${paper}"/>
    <g aria-hidden="true" transform="translate(${cx-16} 216) scale(1.33333)" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[i]}</g>
    <text x="${cx}" y="308" font-size="20" font-weight="600" fill="${color}">${names[i]}</text>
    <text x="${cx}" y="336" font-size="16" fill="${muted}">${captions[i]}</text>
    <text x="${cx}" y="372" font-size="15" font-family="Consolas,monospace" font-weight="700" fill="${color}">${version} · ${gate.decision}</text>
    <rect class="hit" x="${cx-84}" y="136" width="168" height="252" fill="transparent"/>
  </g>`;
}).join('\n');

const svg = figure('pay-102', 464, 'PAY-102 payment review', 'The webhook stays unchanged when a policy revision invalidates the previous review.',
  heading('01', 'PAY-102   /   PAYMENT WEBHOOK', 'Same code, new policy, fresh review.') + stages + `
  <path d="M32 400H1088" stroke="${rule}"/>
  <text x="32" y="440" font-size="19" fill="${muted}">The code stays the same from step 02 onward. At step 04, Confluence policy v4 replaces v3.</text>`);

function box(x,y,name,detail,highlight=false) {
  return `<g text-anchor="middle">
    <rect x="${x}" y="${y}" width="288" height="88" rx="4" fill="${highlight?tint:paper}" stroke="${highlight?accent:rule}" stroke-width="1.5"/>
    <text x="${x+144}" y="${y+36}" font-size="21" font-weight="600" fill="${highlight?accent:ink}">${name}</text>
    <text x="${x+144}" y="${y+64}" font-size="16" fill="${muted}">${detail}</text>
  </g>`;
}
const links = ['M320 196H414','M320 352H414','M320 508H414','M704 352H798','M560 240V302','M560 464V402','M944 464V402','M704 508H794','M944 240V298'];
const architecture = figure('architecture', 608, 'VeriGate on Forge', 'Jira and agent submissions meet policy revisions and stored reviews in a shared readiness engine.',
  heading('02','ATLASSIAN FORGE   /   ARCHITECTURE','What goes into a payment decision?') + `
  <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="${muted}"/></marker></defs>
  ${links.map(d=>`<path d="${d}" fill="none" stroke="${muted}" stroke-width="1.6" marker-end="url(#arrow)"/>`).join('\n')}
  ${box(32,152,'Teamwork Graph','Assigned Jira work')}
  ${box(416,152,'Rovo and MCP','Agent submissions')}
  ${box(800,152,'Forge SQL','Decisions and review history')}
  ${box(32,308,'Jira workbench','Source and requirements')}
  ${box(416,308,'Readiness engine','Code, context and review',true)}
  ${box(800,308,'Jira issue panel','Decision and peer review')}
  ${box(32,464,'Confluence','Linked policy revision')}
  ${box(416,464,'Forge event worker','Flag outdated evidence')}
  ${box(800,464,'Forge Realtime','Refresh issue views')}
  <text x="32" y="588" font-size="18" fill="${muted}">The issue panel reads the latest evidence when a policy change triggers a refresh.</text>`);
writeFileSync(new URL('architecture.svg',import.meta.url), architecture+'\n');
const html = readFileSync(new URL('walkthrough.template',import.meta.url),'utf8')
  .replace('<!-- diagram -->',svg)
  .replace('/* snapshots */', JSON.stringify(steps.map(({source,gate,version},i) => ({
    source, version, title: labels[i], decision: gate.decision, code: gate.codeDigest, review: gate.artifactVersion,
    stale: gate.stale, findings: gate.violations.map(v=>v.reason)
  })),null,2).replaceAll('<','\\u003c'));
writeFileSync(new URL('pay-102.svg',import.meta.url), svg+'\n');
writeFileSync(new URL('pay-102.html',import.meta.url), html);

// GitHub can display SVG images but cannot run the HTML playback controller.
// Reuse its exact paths. Only a decorative route indicator loops here.
const motion = readFileSync(new URL('decision-flow.html', import.meta.url), 'utf8');
const map = motion.match(/<svg [\s\S]*?<\/svg>/)[0];
const animation = `<style>
  .trip { opacity:0 }
  @media screen and (prefers-reduced-motion:no-preference) {
    .trip { stroke-dasharray:8 112; animation:travel 7.2s linear infinite }
    .t2 {animation-delay:1.2s} .t3 {animation-delay:2.4s}
    .t4 {animation-delay:3.6s} .t5 {animation-delay:4.8s} .t6 {animation-delay:6s}
    @keyframes travel {
      0% {opacity:0;stroke-dashoffset:8}
      1% {opacity:1}
      15% {opacity:1}
      16.66%,100% {opacity:0;stroke-dashoffset:-100}
    }
  }
</style>`;
writeFileSync(new URL('decision-flow.svg',import.meta.url), map.replace('<defs>', animation+'\n  <defs>')+'\n');
