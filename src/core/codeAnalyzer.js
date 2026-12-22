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

const MASKING_HELPERS = ['mask', 'redact', 'tokenize', 'last4', 'sha256', 'hmac'];

const LOG_SINK_REGEX = /\b(?:console\.(?:log|info|warn|error|debug)|logger\.(?:info|warn|error|debug|trace))\s*\(/i;
const IDEMPOTENCY_REGEX = /\b(?:idempotency[-_]?key|idempotent|begin\s+transaction|withTransaction|atomic|rollback)\b/i;
const TEST_EVIDENCE_REGEX = /\b(?:node:test|assert\.|expect\(|describe\(|it\(|test\()\b/;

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
  const hasRealCode = combinedCode.trim().length > 0 || String(packageJsonText || '').trim().length > 0;

  const detectedPackages = extractPackagesFromSource({
    packageJsonText,
    codeText: combinedCode
  });

  const lineFindings = [];
  const extractedLogStatements = [];
  let totalLinesScanned = 0;
  let sawIdempotencyGuard = false;
  let sawTestAssertions = false;
  let sawMaskingHelper = false;
  let sawUnmaskedPiiLog = false;

  for (const file of normalizedFiles) {
    const lines = file.content.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx++) {
      totalLinesScanned += 1;
      const line = lines[idx];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
        continue;
      }

      const lower = trimmed.toLowerCase();
      if (IDEMPOTENCY_REGEX.test(trimmed)) sawIdempotencyGuard = true;
      if (TEST_EVIDENCE_REGEX.test(trimmed)) sawTestAssertions = true;
      if (MASKING_HELPERS.some((h) => lower.includes(h))) sawMaskingHelper = true;

      if (LOG_SINK_REGEX.test(trimmed)) {
        extractedLogStatements.push(trimmed);
        const matchedSensitive = SENSITIVE_PII_PATTERNS.find((pat) => {
          const re = new RegExp(`\\b${pat}\\b|['"\`]${pat}['"\`]|\\.${pat}\\b`, 'i');
          return re.test(trimmed);
        });
        const maskedInline = MASKING_HELPERS.some((h) => lower.includes(h));
        if (matchedSensitive && !maskedInline) {
          sawUnmaskedPiiLog = true;
          lineFindings.push({
            file: file.path,
            lineNumber: idx + 1,
            policyHint: 'PCI-4.0-LOG',
            severity: 'CRITICAL',
            snippet: trimmed.slice(0, 140),
            message: `Unmasked sensitive field (${matchedSensitive}) logged at ${file.path}:${idx + 1}`
          });
        }
      }
    }
  }

  const discrepancies = [];
  let verifiedMasking = Boolean(claimedFlags.maskingVerified);
  let verifiedIdempotency = Boolean(claimedFlags.hasIdempotencyProof);
  const verifiedTestEvidence = Boolean(claimedFlags.hasTestEvidence) || sawTestAssertions;

  if (hasRealCode) {
    if (sawUnmaskedPiiLog) {
      if (claimedFlags.maskingVerified === true) {
        discrepancies.push(
          `Agent claimed maskingVerified=true, but static scan found ${lineFindings.length} unmasked PII/PCI log(s) (${lineFindings[0].file}:${lineFindings[0].lineNumber}).`
        );
      }
      verifiedMasking = false;
    } else if (normalizedFiles.length > 0 && extractedLogStatements.length === 0 && !sawMaskingHelper) {
      verifiedMasking = Boolean(claimedFlags.maskingVerified);
    } else if (normalizedFiles.length > 0 && !sawUnmaskedPiiLog) {
      verifiedMasking = sawMaskingHelper || extractedLogStatements.length > 0 || Boolean(claimedFlags.maskingVerified);
    }

    if (normalizedFiles.length > 0) {
      if (claimedFlags.hasIdempotencyProof === true && !sawIdempotencyGuard) {
        discrepancies.push(
          'Agent claimed hasIdempotencyProof=true, but static code analysis found no idempotency key or transaction guard in submitted source.'
        );
        verifiedIdempotency = false;
      } else if (sawIdempotencyGuard) {
        verifiedIdempotency = true;
      }
    }
  }

  const mergedModifiedFiles = [
    ...new Set([
      ...(Array.isArray(claimedFlags.modifiedFiles) ? claimedFlags.modifiedFiles : []),
      ...normalizedFiles.map((f) => f.path)
    ])
  ];

  const mergedPackages = [
    ...new Set([
      ...(Array.isArray(claimedFlags.addedPackages) ? claimedFlags.addedPackages : []),
      ...detectedPackages
    ])
  ];

  const mergedLogs = [
    ...new Set([
      ...(Array.isArray(claimedFlags.logStatements) ? claimedFlags.logStatements : []),
      ...extractedLogStatements
    ])
  ];

  return {
    hasRealCode,
    scannedFilesCount: normalizedFiles.length,
    totalLinesScanned,
    detectedPackages,
    extractedLogStatements,
    lineFindings,
    verifiedMasking,
    verifiedIdempotency,
    verifiedTestEvidence,
    discrepancies,
    codeDigest: sha256Hex({ files: normalizedFiles, packageJsonText }),
    derivedManifest: {
      modifiedFiles: mergedModifiedFiles,
      addedPackages: mergedPackages,
      logStatements: mergedLogs,
      sourceCode: combinedCode,
      lineFindings,
      discrepancies,
      maskingVerified: verifiedMasking,
      hasIdempotencyProof: verifiedIdempotency,
      hasTestEvidence: verifiedTestEvidence,
      rationale: claimedFlags.rationale || ''
    }
  };
}
