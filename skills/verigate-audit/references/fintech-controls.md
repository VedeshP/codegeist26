# VeriGate FinTech Control Reference

| Policy ID | Framework | Severity | Enforced Rule |
| :--- | :--- | :--- | :--- |
| `PCI-4.0-LOG` | PCI-DSS 4.0 | CRITICAL | Zero PAN, CVV, SSN, or unmasked cardholder PII in payment-path logs. |
| `PCI-4.0-DEP` | PCI-DSS 4.0 | HIGH | Blocks unapproved crypto/network packages without Security ADR exemption. |
| `PCI-4.0-IDEM` | PCI-DSS 4.0 | CRITICAL | Payment/ledger mutations require idempotency keys and atomic transactions. |
| `SOC2-CC8.1-4EYES` | SOC 2 CC8.1 | CRITICAL | Separation of duties (`authorId != reviewerId`) + automated test evidence. |
| `DORA-SOX-FREEZE` | DORA / SOX ITGC | HIGH | Holds high-impact changes during active SEV-1 incidents or change freeze windows. |
