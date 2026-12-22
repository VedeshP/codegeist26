import { parse } from '@babel/parser';
import { sha256Hex } from './provenance.js';

const SENSITIVE_PII_PATTERNS = [
  'cardnumber',
  'pan',
  'cvv',
  'cvc',
  'trackdata',
  'ssn',
  'taxid',
  'routingnumber'
];

/**
 * Extracts package names declared in a package.json string or imported via ESM/CJS statements.
 */
export function extractPackagesFromSource({ packageJsonText = '', codeText = '' } = {}) {
  const packages = new Set();

  if (packageJsonText && typeof packageJsonText === 'string') {
    try {
      const parsed = JSON.parse(packageJsonText);
      for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
        if (parsed?.[section] && typeof parsed[section] === 'object') {
          for (const pkg of Object.keys(parsed[section])) {
            packages.add(pkg.trim());
          }
        }
      }
    } catch {
      // Fall back to line scan below if partial JSON snippet was passed
      const pkgRegex = /"([a-z0-9@._/-]+)"\s*:\s*"[\^~>=<\d.*x]+"/gi;
      let match;
      while ((match = pkgRegex.exec(packageJsonText)) !== null) {
        if (!['version', 'node'].includes(match[1].toLowerCase())) {
          packages.add(match[1]);
        }
      }
    }
  }

  const importRegex = /(?:import\s+[\s\S]*?\s+from\s+|require\s*\()\s*['"]([^'"]+)['"]/g;
  let imp;
  while ((imp = importRegex.exec(codeText || '')) !== null) {
    const spec = imp[1].trim();
    if (!spec || spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('node:')) {
      continue;
    }
    const normalized = spec.startsWith('@')
      ? spec.split('/').slice(0, 2).join('/')
      : spec.split('/')[0];
    packages.add(normalized);
  }

  return [...packages];
}

/**
 * Deterministic static code, dependency, and discrepancy analyzer for FinTech changes.
 * Prevents AI agents from bypassing compliance via self-reported boolean flags.
 */
export function analyzeCodeSubmission({
  sensitiveFields = [],
  files = [],
  codeSnippet = '',
  packageJsonText = '',
  claimedFlags = {},
  defaultFilePath = '/payments/change.js'
} = {}) {
  const normalizedFiles = Array.isArray(files) && files.length > 0
    ? files.map((f, idx) => ({
        path: String(f.path || `/payments/file-${idx + 1}.js`),
        content: String(f.content || '')
      }))
    : codeSnippet
      ? [{ path: String(claimedFlags.modifiedFiles?.[0] || defaultFilePath), content: String(codeSnippet) }]
      : [];

  const combinedCode = normalizedFiles.map((f) => f.content).join('\n');
  const hasRealCode = combinedCode.trim().length > 0;

  const detectedPackages = extractPackagesFromSource({
    packageJsonText,
    codeText: combinedCode
  });

  const lineFindings = [], holds = [], discrepancies = [];
  let parsed = hasRealCode, verifiedIdempotency = false, totalLinesScanned = 0;
  const sensitive = new Set([...SENSITIVE_PII_PATTERNS, ...sensitiveFields.map(f => f.toLowerCase())]);
  const name = n => n?.name || n?.value || '';
  const member = n => String(name(n?.property));
  const call = n => n?.type === 'CallExpression' || n?.type === 'OptionalCallExpression';
  function walk(node, visit) {
    if (!node || typeof node !== 'object' || visit(node) === false) return;
    for (const value of Object.values(node)) if (typeof value === 'object') walk(value, visit);
  }
  for (const file of normalizedFiles) {
    totalLinesScanned += file.content.split(/\r?\n/).length;
    const stores = new Set(), writes = new Set();
    let ast;
    try {
      ast = parse(file.content, { sourceType: 'unambiguous', plugins: ['typescript','jsx'] });
    } catch {
      parsed = false;
      continue;
    }
    if (!ast.program.body.length) parsed = false;
    walk(ast.program, node => {
      if (!call(node)) return;
      const method = member(node.callee);
      const owner = name(node.callee.object);
      const key = name(node.arguments[0]);
      if (owner && /^idempotencyKey$/i.test(key)) {
        if (method === 'has') stores.add(owner);
        if (method === 'set') writes.add(owner);
      }
      if (!['console','logger'].includes(owner) || !/^(info|warn|log|error|debug|trace)$/.test(method)) return;
      walk(node.arguments, arg => {
        if (call(arg) && /^(maskPan|mask|redact|tokenize|last4)$/i.test(name(arg.callee))) return false;
        if (!['Identifier','StringLiteral'].includes(arg.type)) return;
        const field = String(name(arg)).toLowerCase();
        if (!sensitive.has(field)) return;
        lineFindings.push({ file: file.path, lineNumber: arg.loc.start.line, policyHint: 'PCI-4.0-LOG',
          severity: 'CRITICAL', message: 'Remove or mask ' + field + ' at ' + file.path + ':' + arg.loc.start.line });
      });
    });
    verifiedIdempotency ||= [...stores].some(owner => writes.has(owner));
  }
  if (packageJsonText.trim()) {
    try { if (!JSON.parse(packageJsonText)) parsed = false; } catch { parsed = false; }
  }
  const verifiedMasking = parsed && !lineFindings.length;
  if (claimedFlags.maskingVerified && lineFindings.length) discrepancies.push('Masking claim conflicts with a sensitive log argument.');
  if (claimedFlags.hasIdempotencyProof && parsed && !verifiedIdempotency) discrepancies.push('Replay protection was claimed without a matching key check and write.');
  const codeDigest = sha256Hex({ files: normalizedFiles, packageJsonText });
  // Only diagnostic locations and derived signals cross the persistence boundary.
  return { hasRealCode, scannedFilesCount: normalizedFiles.length, totalLinesScanned, detectedPackages,
    lineFindings, verifiedMasking, verifiedIdempotency, verifiedTestEvidence: false, discrepancies, codeDigest,
    derivedManifest: { parsed, codeDigest, holds, modifiedFiles: normalizedFiles.map(f => f.path),
      addedPackages: [...new Set([...detectedPackages, ...(claimedFlags.addedPackages || [])])],
      lineFindings, discrepancies, maskingVerified: verifiedMasking, hasIdempotencyProof: verifiedIdempotency,
      hasTestEvidence: false, testsClaimed: claimedFlags.hasTestEvidence === true }
  };
}
