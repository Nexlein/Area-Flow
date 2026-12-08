# Accepted dependency findings

Vulnerabilities `npm audit` reports that we cannot fix by updating, why each is not exploitable here, and when to remove it. Evidence for SEC-DEPS.

| Package (via)                               | Severity | Advisories                                                                                              | Why not exploitable here                                                                                                                             | Remove when                                                      | Accepted   |
| ------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------- |
| `tar` 7.5.24 (client dev: `@capacitor/cli`) | High     | 22, all `tar <=8.0.1`: symlink escape, PAX header forgery, memory exhaustion (e.g. GHSA-mhqm-9wj8-w7r4) | Used only at build time to unpack Capacitor's own templates; never extracts an archive a user supplies; not in the server, the web bundle or the APK | `@capacitor/cli` accepts `tar` 8 (9.1.1 still requires `^7.5.3`) | 2026-12-08 |

- **Fact:** every `@capacitor/cli` release up to 9.1.1 depends on `tar ^7.5.3`, and the fixes start at `tar` 8.0.2. (`npm view @capacitor/cli@9.1.1 dependencies.tar`, `npm audit`, 2026-12-08)
- **Rejected:** forcing `tar` 8 with npm `overrides`: a major, ESM-only version under the Capacitor CLI, which could break the APK build for a risk we are not exposed to.
