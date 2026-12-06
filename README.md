# 港盾智審 FinGuard GBA — Neuro-Symbolic Multi-Agent Financial Compliance Governance SaaS

> **首屆「智賦香江」AI 智能體應用大賽（香港數碼港）參賽作品**  
> **Participant Ref:** `OC-CS-1039` ｜ **Team:** `Petter AI Studio` ｜ **Track:** Open Challenge — Commercial Division

🌐 **Live Interactive Demo (Zero-Key Instant Access):** https://dgh19981102-max.github.io/finguard-gba/

## 核心亮點 Core Architecture
- **Agent 0 · Zero-Egress PII Redaction Firewall:** Deterministic regex guard stripping HKID, Mainland 18-digit ID, bank card PANs, IBANs, phone numbers, and emails before any outbound LLM call.
- **Agent 1 · 8-Domain Deterministic Symbolic Engine (45% Weight):** Zero-hallucination verifier covering `AML-01`, `REG-02`, `SOD-03`, `SEC-04` (Anti-Prompt-Injection Shield), `BCP-05`, `MRM-06`, plus HK/GBA **`XBD-07` (PDPO / PIPL / GBA SCC)** and **`SFC-08` (HKMA/SFC GenAI & Wealth Connect)**.
- **Agent 2 · Neural Evasion Auditor (55% Weight · SCNet.AI MaaS Ready):** Native OpenAI-compatible client supporting **SCNet.AI MaaS** (`DeepSeek-V3.2`, `Qwen3-Max`, `Kimi-K2`, `GLM-4.7`) plus Zero-Key Instant Sandbox.
- **Agent 3 · Adversarial Round-2 Arbiter & Hard Veto:** Automatically triggers Round-2 Cross-Examination on extreme divergence (`<=5` vs `>=95`) and enforces deterministic hard veto against prompt-injection attacks.
- **Agent 4 · AI Policy-to-Code & Policy Drift Backtester:** Compiles HKMA/SFC/GBA circulars into executable rules and previews portfolio risk drift.
- **Web Crypto SHA-256 Four-Eyes Ledger:** Cryptographically chained audit trail with real-time tamper detection.

## Local Development & Verification

```bash
npm install
npm test      # 25/25 deterministic Vitest unit tests
npm run build # Zero-error TypeScript + Vite production build
```
