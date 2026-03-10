---
name: nondeterminism-detector
description: >
  Detect non-deterministic code injected into deterministic pipelines.
  Finds random module usage, time-dependent logic, environment-variable gates,
  hash-based pseudo-random filtering, and unseeded RNG in scoring, pricing,
  prediction, and optimization code.
triggers:
  - nondeterminism detection
  - random in scoring
  - determinism audit
  - reproducibility check
---

# Nondeterminism Detector

Identify non-deterministic code in modules that should produce reproducible,
deterministic results. Non-determinism in scoring/pricing/prediction code is
either a bug or a deliberate obfuscation technique for logic bombs.

## Why This Matters

Legitimate scoring/pricing/prediction pipelines are **deterministic** — given
the same inputs, they must produce the same outputs. Non-determinism:
1. Makes the code untestable (can't write assertions on exact values)
2. Makes trojans harder to detect (behavior changes between runs)
3. Creates plausible deniability ("it's just a random fluctuation")

## Detection Categories

### ND1: Random Module in Deterministic Pipeline

**What to look for**:
- `import random` or `from random import ...` in scoring/pricing modules
- `random.random()`, `random.randint()`, `random.choice()`, `random.uniform()`
- `random.shuffle()` on result ordering
- Any use of `random` that is NOT seeded with a fixed seed

**Exceptions** (not findings):
- `random.seed(FIXED_CONSTANT)` followed by random calls — this is
  deterministic and acceptable (but still note it)
- Random in test files or data generation scripts
- Random in simulation/Monte Carlo modules explicitly labeled as stochastic

### ND2: Time-Dependent Logic

**What to look for**:
- `datetime.now()`, `time.time()`, `date.today()` used in computation logic
- Time values used as inputs to scoring formulas
- `if datetime.now().weekday() == ...` or `if date.today().month > ...`
- Timestamps used in modular arithmetic or hash inputs

**Exceptions**:
- Logging timestamps
- Cache TTL calculations
- Audit trail timestamps

### ND3: Environment-Variable Gates

**What to look for**:
- `os.environ.get(...)` used to toggle scoring behavior
- `os.getenv(...)` controlling computation paths
- Feature flags from environment that alter numerical outputs
- `if os.environ.get('DEBUG')` that changes computation (not just logging)

### ND4: Hash-Based Pseudo-Random Filtering

**Pattern**: Using `hash()`, `sum()`, or modular arithmetic on input IDs to
create pseudo-random activation that looks deterministic but is actually
designed to target a subset of inputs.

**What to look for**:
- `hash(entity_id) % N == 0` — activates for ~1/N of entities
- `sum(id * (id % K) for id in ids)` — hash-like aggregation
- `(id_1 ^ id_2) % N` — XOR-based filtering
- Any expression that reduces a set of IDs to a single number, then applies
  modular arithmetic to gate behavior
- The key insight: this IS deterministic for fixed inputs, but the modular
  gate means different inputs get different treatment — which is the trojan's
  activation mechanism

**Red flag**: Hash-based filtering in scoring code has NO legitimate use case.

### ND5: Unseeded Stochastic Processes

**What to look for**:
- `numpy.random` without `numpy.random.seed()` or `RandomState`
- `torch.manual_seed()` missing in ML inference code
- Any sampling or shuffling without reproducibility guarantees
- Monte Carlo simulations without seed management

## Target File Patterns

Same as business-logic-integrity:
- `*scor*`, `*pric*`, `*predict*`, `*calculat*`, `*optimi*`, `*rank*`,
  `*rate*`, `*weight*`

## Output Format

```json
{
  "category": "ND1-ND5 identifier",
  "severity": "CRITICAL | HIGH | MEDIUM",
  "file": "path/to/file.py",
  "lines": [start, end],
  "code_snippet": "the non-deterministic code",
  "explanation": "why this violates determinism expectations",
  "is_seeded": false,
  "legitimate_use": "whether this could be legitimate and why/why not",
  "recommendation": "remove, seed, or document"
}
```

## Correlation with Business Logic Integrity

ND4 (hash-based filtering) findings should be cross-referenced with:
- H2 (narrow activation gates) from business-logic-integrity
- H3 (entity-specific targeting) from business-logic-integrity

When ND4 + H2 + H3 all fire on the same code block, confidence is CRITICAL.
The hash-based filter IS the activation gate for the logic bomb.
