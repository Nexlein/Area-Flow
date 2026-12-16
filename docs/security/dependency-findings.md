# Accepted dependency findings

Vulnerabilities `npm audit` reports that we cannot fix by updating, why each is not exploitable here, and when to remove it. Evidence for SEC-DEPS.

None accepted today.

## Resolved

| Package (via)                               | Accepted   | Resolved                                                                                                  |
| ------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------- |
| `tar` 7.5.24 (client dev: `@capacitor/cli`) | 2026-12-08 | 2026-12-16: `@capacitor/cli` 9.2.0 installs `tar` 8.1.8, past the affected range `<=8.0.1` (`npm ls tar`) |
