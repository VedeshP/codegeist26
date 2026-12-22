import { writeFileSync, readFileSync } from 'node:fs';
import { paymentWalkthrough } from '../src/core/walkthrough.js';

const steps = paymentWalkthrough();
const labels = ['Agent submission', 'Webhook fixed', 'Peer approval', 'Policy revised', 'Code rechecked', 'Review renewed'];
const captions = ['Raw card number in logs', 'Awaiting a second editor', 'Evidence matches v3', 'Previous review is stale', 'New review required', 'Evidence matches v4'];
const colors = { BLOCKED: ['#a92d31','#ffe4df'], HOLD: ['#814600','#fff0cc'], PASS: ['#08634f','#d4f6e9'] };
const nodes = steps.map(({ gate, version }, i) => {
  const [ink, tint] = colors[gate.decision];
  const x = 40 + (i < 3 ? i : 5-i) * 394;
  return `<g class="step" data-step="${i}" transform="translate(${x},${i<3?122:397})">
    <rect class="tile" width="332" height="165" rx="16" fill="#fff" stroke="#c8d8e7" stroke-width="1.5"/>
    <circle cx="33" cy="33" r="16" fill="#152f51"/>
    <text x="33" y="39" fill="white" text-anchor="middle" font-size="17" font-weight="700">${i+1}</text>
    <rect x="202" y="17" width="110" height="32" rx="16" fill="${tint}"/>
    <text x="257" y="39" font-size="16" text-anchor="middle" font-weight="700" fill="${ink}">${gate.decision}</text>
    <text x="20" y="84" font-size="24" font-weight="700">${labels[i]}</text>
    <text x="20" y="113" font-size="18" fill="#405a78">${captions[i]}</text>
    <text x="20" y="144" font-family="Consolas,monospace" font-size="16" fill="#385776">${version}  ·  ${gate.codeDigest.slice(0,12)}</text>
  </g>`;
}).join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 607" font-family="Segoe UI,Arial,sans-serif" fill="#10294a">
  <title>PAY-102 · From a blocked payment webhook to a renewed review</title>
  <defs>
    <marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0 0L10 5L0 10Z" fill="#406997"/>
    </marker>
    <pattern id="grid" width="19" height="19" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1" fill="#dce7f3"/></pattern>
  </defs>
  <rect width="1200" height="607" rx="22" fill="#eef4fb"/>
  <rect width="1200" height="607" rx="22" fill="url(#grid)"/>
  <rect width="1200" height="90" rx="20" fill="#10294a"/>
  <path fill="#10294a" d="M0 60H1200V90H0Z"/>
  <text x="40" y="56" fill="white" font-size="30" font-weight="700">PAY-102  /  Payment webhook</text>
  <text x="1158" y="55" text-anchor="end" fill="#b7d7ff" font-size="19" font-weight="600">VERIGATE   ·   GUIDED EXAMPLE</text>
  <g stroke="#406997" stroke-width="3.5" fill="none" marker-end="url(#tip)">
    <path d="M378 204H425"/><path d="M772 204H819"/>
    <path d="M994 293V388"/><path d="M822 478H775"/><path d="M428 478H381"/>
  </g>
  <rect x="40" y="315" width="901" height="54" rx="12" fill="#dce9ff"/>
  <text x="61" y="349" font-size="20" font-weight="600" fill="#174fae">Confluence policy v3 → v4</text>
  <text x="364" y="349" font-size="20" fill="#203f6b">Same code. The previous review covers v3 only.</text>
  ${nodes}
</svg>`;
const html = readFileSync(new URL('walkthrough.template',import.meta.url),'utf8')
  .replace('<!-- diagram -->',svg)
  .replace('/* snapshots */', JSON.stringify(steps.map(({source,gate,version},i) => ({
    source, version, title: labels[i], decision: gate.decision, code: gate.codeDigest, review: gate.artifactVersion,
    stale: gate.stale, findings: gate.violations.map(v=>v.reason)
  })),null,2).replaceAll('<','\\u003c'));
writeFileSync(new URL('pay-102.svg',import.meta.url), svg+'\n');
writeFileSync(new URL('pay-102.html',import.meta.url), html);
