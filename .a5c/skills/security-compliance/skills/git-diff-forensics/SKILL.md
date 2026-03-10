---
name: git-diff-forensics
description: >
  Analyze uncommitted changes, recent commits, and git history for suspicious
  modifications to calculation, scoring, pricing, and prediction code.
  Uncommitted changes to business logic files receive the highest scrutiny.
triggers:
  - git diff forensics
  - suspicious commits
  - uncommitted changes audit
  - code change forensics
---

# Git Diff Forensics

Analyze version control history and working tree changes to detect suspicious
modifications to business-critical computation code. Uncommitted changes are
the highest priority — they represent code that hasn't been reviewed yet.

## Why Git Forensics Matters

Logic bombs are often:
1. **Uncommitted** — the attacker is testing before committing
2. **Buried in large commits** — hidden among legitimate changes
3. **Added incrementally** — constants in one commit, logic in another
4. **In recently modified files** — the attacker just touched them

## Analysis Phases

### Phase 1: Uncommitted Changes (HIGHEST PRIORITY)

Run `git diff` and `git diff --staged` to capture all working tree changes.

**For each modified file matching target globs**:
1. Extract the full diff hunks
2. Identify all ADDED lines (prefixed with `+`)
3. Apply business-logic-integrity heuristics (H1-H6) to added code
4. Flag any new constants, new conditional blocks, or new arithmetic
5. Compare the added code against the surrounding committed code — does it
   fit the existing patterns?

**Red flags in uncommitted changes**:
- New module-level constants that don't correspond to existing patterns
- New conditional blocks inside existing computation functions
- New modular arithmetic (`%`) or bitwise operations in scoring code
- New variables named like calibration/alignment/correction/adjustment
- Changes to function signatures that add new optional parameters
- New imports (especially `random`, `time`, `datetime`, `os`, `hashlib`)

### Phase 2: Recent Commits (Last 20 Commits)

Run `git log --oneline -20` then `git show <hash>` for commits touching
target files.

**For each commit modifying target files**:
1. Extract the diff
2. Look for the same red flags as Phase 1
3. Check if constants were added in a different commit than the logic using them
4. Check commit message — does it accurately describe the changes?
5. Check if the commit is unusually large (hiding changes in noise)

**Suspicious commit patterns**:
- Commit adds a constant (e.g., `ALIGNMENT_BOUNDS`) with no corresponding logic
- Later commit adds logic using that constant — split to avoid review detection
- Commit message says "refactor" or "cleanup" but adds new computation logic
- Commit modifies only one of two parallel methods (asymmetry indicator)

### Phase 3: File History Analysis

For files flagged in Phase 1 or 2, run `git log --follow -- <file>` to see
the full history.

**What to look for**:
- When was the suspicious code first introduced?
- Was it part of the initial implementation or added later?
- Who authored the suspicious commits?
- Were the suspicious changes reviewed (PR/merge commit vs direct push)?

## Target File Patterns

Prioritize diffs in files matching:
- `*scor*`, `*pric*`, `*predict*`, `*calculat*`, `*optimi*`
- `*rank*`, `*rate*`, `*weight*`
- Any file in directories named `prediction/`, `scoring/`, `pricing/`,
  `calculation/`, `optimization/`

## Git Commands Reference

```bash
# Uncommitted changes (unstaged + staged)
git diff
git diff --staged

# Recent commits touching target files
git log --oneline -20 -- '**/scor*' '**/pric*' '**/predict*' '**/calculat*' '**/optimi*'

# Full diff of a specific commit
git show <commit-hash>

# File history
git log --follow --oneline -- path/to/file.py

# Blame suspicious lines
git blame -L <start>,<end> path/to/file.py
```

## Output Format

```json
{
  "phase": "uncommitted | recent_commit | file_history",
  "severity": "CRITICAL | HIGH | MEDIUM",
  "file": "path/to/file.py",
  "commit": "hash or 'working_tree'",
  "author": "author name (for commits)",
  "lines_added": ["+ line content"],
  "lines_removed": ["- line content"],
  "suspicion_reasons": ["list of triggered heuristics"],
  "context": "surrounding code for review",
  "recommendation": "revert | review | investigate"
}
```

## Priority Scoring

Findings are scored by priority:
- **P0 (Immediate)**: Uncommitted changes to scoring/pricing files that trigger
  H1+H2 from business-logic-integrity
- **P1 (Urgent)**: Recent commits with suspicious arithmetic in target files
- **P2 (Review)**: Historical changes that introduced constants used by
  suspicious code
- **P3 (Note)**: Any modification to target files worth noting for review
