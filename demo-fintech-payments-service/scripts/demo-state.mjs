import { BUGGY_WEBHOOK, BUGGY_PKG, FIXED_WEBHOOK, FIXED_PKG } from '../../src/core/webhookExamples.js';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] || 'buggy';

if (mode === 'fixed') {
  writeFileSync(join(rootDir, 'src', 'webhook.js'), FIXED_WEBHOOK, 'utf8');
  writeFileSync(join(rootDir, 'package.json'), FIXED_PKG, 'utf8');
  console.log('Applied COMPLIANT webhook.js + clean package.json state.');
} else {
  writeFileSync(join(rootDir, 'src', 'webhook.js'), BUGGY_WEBHOOK, 'utf8');
  writeFileSync(join(rootDir, 'package.json'), BUGGY_PKG, 'utf8');
  console.log('Restored BUGGY pre-demo webhook.js + crypto-js package.json state.');
}
