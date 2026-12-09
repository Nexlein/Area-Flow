# Security evidence

One evidence note per selected SEC feature, from [`0000-template.md`](0000-template.md) (structure of [`area-security_evidence.pdf`](../subject/area-security_evidence.pdf)). Security work must be demonstrated, not only described: the evaluator may pick one claim and ask us to reproduce it live, and a claim that cannot be reproduced is not demonstrated.

The reasoning expected: attack scenario, observation, protection, verification. Not a checklist claiming that protections exist.

Dependency vulnerabilities we cannot fix by updating are justified in [`dependency-findings.md`](dependency-findings.md).

| Feature    | Claim                                                                     | Note                           | Last verified |
| ---------- | ------------------------------------------------------------------------- | ------------------------------ | ------------- |
| SEC-CRYPTO | A database dump shows no usable Service token; a changed token is refused | [SEC-CRYPTO.md](SEC-CRYPTO.md) | 2026-12-09    |
