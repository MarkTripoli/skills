# Risk assessment

## Contents

- OWASP mapping
- Known CVEs in dependencies
- Exclusion rules
- Likelihood and overall risk
- Source

The audit method decides whether a defect is real. This file decides how a confirmed defect is labelled, which candidates are dropped, and the overall risk.

## OWASP mapping

Map every finding to one web category. Add the API or LLM category when the code is an API or calls a model.

| Web (Top 10:2025) | Typical defects |
|---|---|
| A01:2025 Broken Access Control | missing ownership or tenant check, IDOR, privilege escalation, path traversal, CORS that trusts any origin, SSRF |
| A02:2025 Security Misconfiguration | debug on, default credentials, permissive headers, verbose errors, open admin port |
| A03:2025 Software Supply Chain Failures | dependency with a reached advisory, unpinned or typosquatted package, unsafe build or release step |
| A04:2025 Cryptographic Failures | weak or home-made crypto, predictable randomness for secrets, missing TLS verification, hard-coded key |
| A05:2025 Injection | SQL, NoSQL, command, template, LDAP, XPath injection; XSS |
| A06:2025 Insecure Design | business-logic flaw, missing limit on a sensitive flow, trust in client state |
| A07:2025 Authentication Failures | auth bypass, session fixation, token not checked for expiry, signature or audience, weak reset flow, credential stuffing with no limit |
| A08:2025 Software or Data Integrity Failures | unsafe deserialization, unsigned update, unverified webhook |
| A09:2025 Security Logging and Alerting Failures | secret or personal data in logs, security event not logged where the owners require it |
| A10:2025 Mishandling of Exceptional Conditions | fail-open error path, check skipped on exception, crash that leaks state |

API Security Top 10:2023: API1 Broken Object Level Authorization, API2 Broken Authentication, API3 Broken Object Property Level Authorization, API4 Unrestricted Resource Consumption, API5 Broken Function Level Authorization, API6 Unrestricted Access to Sensitive Business Flows, API7 Server Side Request Forgery, API8 Security Misconfiguration, API9 Improper Inventory Management, API10 Unsafe Consumption of APIs.

LLM Top 10:2025: LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM03 Supply Chain, LLM04 Data and Model Poisoning, LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM07 System Prompt Leakage, LLM08 Vector and Embedding Weaknesses, LLM09 Misinformation, LLM10 Unbounded Consumption.

Give the most specific CWE the evidence supports, for example CWE-639 for a missing ownership check, CWE-89 for SQL injection, CWE-287 for an authentication bypass. Link it as `https://cwe.mitre.org/data/definitions/<n>.html`; link an advisory as `https://osv.dev/vulnerability/<id>`, which takes CVE, GHSA and MAL ids.

## Known CVEs in dependencies

`scan-deps.cjs` asks OSV for each locked version; `exploit-intel.cjs` adds the CISA KEV entry, the EPSS score and the malicious flag. Decide each advisory in this order:

1. Malicious package (a `MAL-` id): a blocking finding at critical, A03:2025, whatever the code calls. The fix is to remove the package and rotate any secret the install could read.
2. CVE in CISA KEV: likelihood high. Reached: a blocking finding at the advisory's severity, at least high. Not reached: an advisory, with the KEV due date.
3. EPSS of 0.1 or more: likelihood high. Below 0.1: likelihood from the reachable path, as for any finding.
4. Otherwise decide whether this code reaches the affected function with attacker-controlled input. Reached: a finding under A03:2025 with the advisory's own severity as the ceiling. Not reached: a row in `## Dependencies` with `Reached: no` and the reason.

Fill the KEV and EPSS columns of `## Dependencies` from `intel.md`; write `not checked` when a feed failed. To check one id by hand, read `https://osv.dev/vulnerability/<id>`, or search the KEV catalog at `https://www.cisa.gov/known-exploited-vulnerabilities-catalog`.

## Exclusion rules

Drop a candidate, and list it under `## Excluded`, when it is only:

1. Denial of service by volume, rate limiting, or memory or CPU exhaustion, unless one request from a low-trust actor stops a shared service.
2. Missing hardening or best practice with no reachable boundary violation.
3. A theoretical race or timing difference with no shown window and result.
4. Input validation on a field that reaches no security decision.
5. A secret in a local file outside version control, or a value the operator controls (environment variable, CLI flag, deployed config).
6. Code used only by tests, fixtures or examples.
7. Log spoofing, or logging of data that is neither secret nor personal.
8. SSRF that controls only the path, not the host or scheme.
9. React or another auto-escaping framework, unless the code bypasses escaping (`dangerouslySetInnerHTML`, `v-html`, `| safe`).
10. A missing permission check in client-side code when the server enforces it.
11. A memory-safety issue in a memory-safe language outside `unsafe` or native bindings.
12. A crash with no security effect.

A rule never drops a candidate that the repository threat model names under `Wanted`, or one whose severity is critical.

## Likelihood and overall risk

Likelihood:

- high: an unauthenticated or ordinary user can trigger it with one request and no special condition.
- medium: it needs an account with a specific role, a non-default setting, or user interaction.
- low: it needs another defect, insider access or an unusual deployment.

| Severity \ Likelihood | high | medium | low |
|---|---|---|---|
| critical | High | High | Medium |
| high | High | Medium | Medium |
| medium | Medium | Medium | Low |
| low or informational | Low | Low | Low |

The overall risk is the highest level of any finding, including reached dependency advisories. With no finding it is Low. A `blocked` review has no level: write `risk: unknown`.

## Source

- OWASP Top 10:2025, https://owasp.org/Top10/
- OWASP API Security Top 10:2023, https://owasp.org/API-Security/
- OWASP Top 10 for LLM Applications 2025, https://genai.owasp.org/llm-top-10/
- CISA Known Exploited Vulnerabilities catalog, https://www.cisa.gov/known-exploited-vulnerabilities-catalog
- FIRST EPSS, https://www.first.org/epss/
- OpenSSF malicious packages, https://github.com/ossf/malicious-packages
