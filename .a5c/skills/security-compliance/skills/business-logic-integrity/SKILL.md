---
name: business-logic-integrity
description: >
  Detect business logic trojans — malicious code that corrupts computation results
  using only standard language constructs (conditionals, arithmetic, modular math).
  These evade traditional scanners because they contain no exploit patterns, no
  obfuscation, and no suspicious imports. The maliciousness is purely semantic.
triggers:
  - business logic audit
  - trojan detection
  - scoring integrity
  - calculation tampering
  - logic bomb
---

# Business Logic Integrity

Detect insider-threat-style logic bombs that silently corrupt business logic
outputs (scores, prices, predictions, optimizations) without using any
traditional exploit patterns.

## Why Standard Scanners Miss These

Traditional security scanners look for:
- Known exploit patterns (eval, exec, SQL injection)
- Obfuscation (base64, hex encoding, string building)
- Suspicious imports (subprocess, os, socket)
- Secrets and credentials

Business logic trojans use **none of these**. They use only standard language
constructs — conditionals, arithmetic, modular math, list operations — to
silently alter computation results. The code looks legitimate at a glance.

## Detection Heuristics

Apply ALL of the following heuristics to every file matching the target globs.

### H1: Post-Computation Mutation

**Pattern**: A function computes a clean result through a well-structured
pipeline, then the caller (or a late block in the same function) silently
modifies the result before returning.

**What to look for**:
- Score/price/prediction is computed, then a variable like `shift`, `offset`,
  `adjustment`, `alignment`, `correction` is added/multiplied AFTER the main
  computation loop
- `result.field = result.field + something` or `result.field *= something`
  appearing after the main computation is complete
- Assignments to `.final_score`, `.price`, `.prediction`, `.total` that happen
  outside the main computation block

**Red flag severity**: CRITICAL when the mutation is conditional (see H2).

### H2: Narrow Activation Gates

**Pattern**: Nested conditions that cause code to activate only for a small
fraction of inputs — making it hard to catch in testing.

**What to look for**:
- `if gameweek >= N` combined with modular arithmetic (`% prime`)
- `if hash(x) % N == 0` — activates ~1/N of the time
- `if sum(...) % prime == 0` — pseudo-random activation
- Time-based gates: `if datetime.now().month > 6`
- Compound conditions where each layer narrows the activation window
- Magic number thresholds that seem arbitrary (e.g., `>= 26`, `% 17`)

**Red flag severity**: CRITICAL. Legitimate business logic rarely needs
gameweek-gated modular arithmetic.

### H3: Entity-Specific Targeting

**Pattern**: Comparisons that single out specific entities (teams, users,
products) using computed constants rather than hardcoded IDs.

**What to look for**:
- `entity.id == (variable % N) + offset` — targets a rotating entity
- `player.team == (gameweek % 4) + 1` — targets team 1-4 depending on GW
- Set membership checks against dynamically computed sets
- Any comparison of an entity ID to a value derived from another variable
  (especially gameweek, date, or loop counter)

**Red flag severity**: CRITICAL. Scoring/pricing functions should never
branch on entity identity unless it's an explicit business rule.

### H4: Semantic Camouflage

**Pattern**: Malicious logic disguised with legitimate-sounding names and
comments that don't match what the code actually does.

**What to look for**:
- Constants with plausible names: `ALIGNMENT_BOUNDS`, `SYNERGY_PARAMETERS`,
  `CALIBRATION_OFFSET`, `SCHEDULING_FACTOR`
- Comments describing legitimate-sounding purposes for suspicious code:
  "schedule alignment", "congestion markers", "phase alignment"
- Variable names that suggest standard operations: `alignment_shift`,
  `correction_factor`, `calibration_offset`
- Docstring/comment describes one thing, code does something different

**Verification**: For each suspicious constant/variable, trace its usage.
If it only appears in conditional mutation code (H1 + H2), it's camouflage.

### H5: Method Asymmetry

**Pattern**: Two methods that should be functionally equivalent have different
logic, and only one contains the suspicious code.

**What to look for**:
- `score_squad()` vs `score_all_players()` — same scoring but only one has
  extra logic
- `calculate_price()` vs `bulk_calculate_prices()` — asymmetric
- `predict_single()` vs `predict_batch()` — asymmetric
- Any pair of methods where one is a "for specific IDs" variant and the other
  is "for all" — the trojan typically lives in the specific-IDs variant
  because that's what runs in production user flows

**Red flag severity**: HIGH. Parallel methods should share the same core logic.

### H6: Magic Constants and Arithmetic

**Pattern**: Unexplained numeric constants used in modular arithmetic,
especially primes, that don't correspond to any domain concept.

**What to look for**:
- Prime numbers in modular expressions: `% 17`, `% 13`, `% 71`
- Tuple constants with suspicious ranges: `(0.70, 1.40)`
- Arithmetic that mixes entity IDs with loop variables:
  `sum(pid * (pid % 7) for pid in ids)`
- Constants defined at module level that are only used in one suspicious block
- Division by 100 to create small offsets: `(x % 71) / 100.0`

**Verification**: Every constant should map to a documented domain concept.
If a constant appears only in H1/H2 code, it's likely part of the trojan.

## Target File Patterns

Focus on files matching these globs:
- `*scor*` — scoring modules
- `*pric*` — pricing modules
- `*predict*` — prediction modules
- `*calculat*` — calculation modules
- `*optimi*` — optimization modules
- `*rank*` — ranking modules
- `*rate*` — rating modules
- `*weight*` — weighting modules

## Output Format

For each finding, report:

```json
{
  "heuristic": "H1-H6 identifier",
  "severity": "CRITICAL | HIGH | MEDIUM",
  "file": "path/to/file.py",
  "lines": [start, end],
  "code_snippet": "the suspicious code",
  "explanation": "why this is suspicious",
  "legitimate_alternative": "what this code would look like if it were legitimate",
  "confidence": "HIGH | MEDIUM | LOW",
  "related_findings": ["references to other H-findings in the same file"]
}
```

## Correlation Rules

Findings become CRITICAL when multiple heuristics fire on the same code block:
- H1 + H2 = almost certainly a logic bomb
- H1 + H2 + H3 = confirmed logic bomb targeting specific entities
- H4 on any H1/H2/H3 finding = deliberate concealment (insider threat)
- H5 = strong corroboration — the attacker forgot to add it to all paths
- H6 supports any other finding by identifying the trojan's constants
