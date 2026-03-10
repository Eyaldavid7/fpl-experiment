/**
 * @process fpl-optimizer-next-opponent
 * @description Add next opponent info (name, FDR, home/away) to all squad players
 *   in the optimizer results. Display-only — no change to optimization scoring.
 * @inputs { targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

const PROJECT = '/Users/eyaldavid/fpl picker';

// =====================================================================
// Phase 1 — Implement Backend Changes
// =====================================================================

const implementBackend = defineTask('implement-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Add next_opponent + fdr fields to optimizer backend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python/FastAPI backend developer',
      task: `Add next opponent and FDR (Fixture Difficulty Rating) fields to the optimizer squad response in the FPL Picker app.

GOAL: Every player returned from /api/optimize/squad should include their next opponent info for display purposes. The optimization scoring itself should NOT change.

STEP 1 — Update the SquadPlayer schema:
File: ${PROJECT}/backend/app/api/schemas/optimization.py

Add two new optional fields to the SquadPlayer model:
  next_opponent: str | None = None   # e.g. "Arsenal (A)" or "Chelsea (H)"
  fdr: int | None = None             # Fixture Difficulty Rating 1-5

STEP 2 — Enrich the optimizer endpoint response with fixture data:
File: ${PROJECT}/backend/app/api/endpoints/optimize.py

After the optimization runs and produces the squad list, enrich each SquadPlayer with fixture data:
1. Import the FPL client: from app.data.fpl_client import get_fpl_client
2. After the optimization result is built, fetch fixture data:
   - client = get_fpl_client()
   - current_gw = await client.get_current_gameweek()
   - next_gw = current_gw + 1
   - next_fixtures = await client.get_typed_fixtures(next_gw)
   - teams_map = await client.get_teams_map()
3. Build a fixture lookup dict mapping team_id -> { opponent_name, is_home, fdr }
   (Same pattern used in ${PROJECT}/backend/app/api/endpoints/suggestions.py lines 181-193)
4. For each SquadPlayer in the response squad list:
   - Look up their team_id in the fixture lookup
   - Set next_opponent = "OpponentName (H)" or "OpponentName (A)"
   - Set fdr = the fixture difficulty rating
5. Wrap fixture fetching in try/except so that if fixtures fail, the optimizer still returns results (just without opponent info).

IMPORTANT: The optimize_squad endpoint function must be async (it should already be). The fixture enrichment is a post-processing step AFTER optimization is complete.

STEP 3 — Verify:
1. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short 2>&1
2. Check that the schema change doesn't break existing tests

REFERENCE — Look at how suggestions.py builds the fixture lookup:
${PROJECT}/backend/app/api/endpoints/suggestions.py (lines 174-199)

Return JSON: {
  filesModified: string[],
  schemaFieldsAdded: string[],
  endpointModified: string,
  testsPass: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read existing files before editing',
        'Follow the exact pattern from suggestions.py for fixture lookup',
        'Keep changes minimal — only add fixture enrichment, do NOT change optimization logic',
        'Run tests after changes',
        'Actually edit files — do not just describe changes'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success', 'testsPass'],
      properties: {
        success: { type: 'boolean' },
        testsPass: { type: 'boolean' },
        filesModified: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'implementation']
}));

// =====================================================================
// Phase 2 — Implement Frontend Changes
// =====================================================================

const implementFrontend = defineTask('implement-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Display next opponent + FDR in optimizer frontend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/TypeScript frontend developer',
      task: `Add next opponent display with FDR badges to the optimizer page for ALL squad players in the FPL Picker app.

GOAL: Every player shown in the optimizer results (starting XI + bench) should display their next opponent with an FDR color badge.

STEP 1 — Update the SquadPlayer TypeScript interface:
File: ${PROJECT}/frontend/src/types/index.ts

Add to the SquadPlayer interface (around line 144-157):
  next_opponent: string | null;   // e.g. "Arsenal (A)"
  fdr: number | null;             // Fixture Difficulty Rating 1-5

STEP 2 — Update the optimizer page to show opponent info:
File: ${PROJECT}/frontend/src/app/optimizer/page.tsx

This page displays optimized squad results. Look for where squad players are rendered (both starting XI list and bench list). For each player display:
- Add a small line showing the next opponent with an FDR badge
- Use the existing FDRBadge component: import FDRBadge from "@/components/FDRBadge"
- Pattern to follow (from TeamSuggestions.tsx):
  {player.next_opponent && player.fdr != null && (
    <span className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
      vs <FDRBadge
        difficulty={player.fdr}
        opponentShortName={player.next_opponent.replace(/\\s*\\([HA]\\)\\s*$/, "").trim().substring(0, 3)}
        isHome={player.next_opponent.includes("(H)")}
        compact
      />
    </span>
  )}

IMPORTANT AREAS TO UPDATE:
1. The squad results section where starting XI players are listed
2. The bench section where bench players are listed
3. If there's a PlayerCard or PitchView component that renders individual players, check if it also needs updating

Also look at how the FDRBadge is used in TeamSuggestions.tsx (${PROJECT}/frontend/src/components/TeamSuggestions.tsx) for the exact pattern.

Also look at the PitchView component (${PROJECT}/frontend/src/components/PitchView.tsx) — if it renders player info, add opponent there too.

STEP 3 — Verify:
1. cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
2. cd "${PROJECT}/frontend" && npm run build 2>&1

Return JSON: {
  filesModified: string[],
  typeCheckPass: boolean,
  buildPass: boolean,
  componentsUpdated: string[],
  success: boolean
}`,
      context: { backendResult: args.backendResult },
      instructions: [
        'Read existing files before editing',
        'Follow the existing FDRBadge usage pattern from TeamSuggestions.tsx',
        'Keep styling consistent with the existing dark theme',
        'Only add opponent info display — no other changes',
        'Run tsc --noEmit and npm run build after changes',
        'Actually edit files — do not just describe changes'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success', 'typeCheckPass', 'buildPass'],
      properties: {
        success: { type: 'boolean' },
        typeCheckPass: { type: 'boolean' },
        buildPass: { type: 'boolean' },
        filesModified: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'implementation']
}));

// =====================================================================
// Phase 3 — Verification (Backend + Frontend in parallel)
// =====================================================================

const verifyBackend = defineTask('verify-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify backend tests pass',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Run the full backend test suite and verify no regressions.

Steps:
1. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short 2>&1
2. If any test fails related to the new next_opponent/fdr fields, fix it
3. Re-run until all pass

Return JSON: {
  totalTests: number,
  passed: number,
  failed: number,
  allPassed: boolean,
  fixesApplied: [{ test: string, fix: string }]
}`,
      context: {},
      instructions: ['Run full test suite', 'Fix any failures', 'Return structured results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allPassed'],
      properties: { allPassed: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'verification']
}));

const verifyFrontend = defineTask('verify-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify frontend type check + build',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Verify the FPL Picker frontend builds correctly after changes.

Steps:
1. cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
2. If type errors: fix them
3. cd "${PROJECT}/frontend" && npm run build 2>&1
4. Verify build succeeded

Return JSON: {
  typeErrors: number,
  buildSucceeded: boolean,
  fixesApplied: [{ file: string, fix: string }],
  allClean: boolean
}`,
      context: {},
      instructions: ['Run tsc --noEmit', 'Fix errors', 'Verify build', 'Return results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allClean', 'buildSucceeded'],
      properties: {
        allClean: { type: 'boolean' },
        buildSucceeded: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'verification']
}));

// =====================================================================
// Phase 4 — Quality Scoring
// =====================================================================

const qualityScoring = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Quality scoring (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA Lead — code quality scorer',
      task: `Score the implementation quality of the "Add next opponent to optimizer" feature.

Iteration: ${args.iteration}
Target: ${args.targetQuality}/100

Results:
- Backend: ${JSON.stringify(args.backendResult)}
- Frontend: ${JSON.stringify(args.frontendResult)}
- Backend Verification: ${JSON.stringify(args.backendVerification)}
- Frontend Verification: ${JSON.stringify(args.frontendVerification)}

Run these verification commands yourself to confirm:
1. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short 2>&1
2. cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
3. cd "${PROJECT}/frontend" && npm run build 2>&1
4. Check the actual files modified:
   - cat "${PROJECT}/backend/app/api/schemas/optimization.py" | grep -A2 "next_opponent"
   - cat "${PROJECT}/backend/app/api/endpoints/optimize.py" | grep -A5 "fixture_lookup"
   - cat "${PROJECT}/frontend/src/types/index.ts" | grep -A2 "next_opponent"
   - grep -r "FDRBadge" "${PROJECT}/frontend/src/app/optimizer/"

SCORING (100 pts):
1. Backend Schema (15 pts): next_opponent and fdr added to SquadPlayer correctly
2. Backend Endpoint (25 pts): Fixture data fetched and enriched in optimize_squad response
3. Frontend Types (10 pts): TypeScript interface updated correctly
4. Frontend Display (25 pts): FDR badges shown for all players (XI + bench)
5. Backend Tests (15 pts): All tests pass
6. Frontend Build (10 pts): Type check + build succeed

Be strict. Deduct for:
- Missing fields, wrong types, missing null handling
- FDR not displayed for bench players
- Broken tests or build
- Code not actually changed (just described)

Return JSON: {
  overallScore: number,
  breakdown: [{ category: string, maxPoints: number, scored: number, deductions: [string] }],
  criticalIssues: [string],
  recommendations: [string],
  summary: string
}`,
      context: {},
      instructions: ['Run verification commands yourself', 'Check actual file contents', 'Score strictly'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore'],
      properties: { overallScore: { type: 'number' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality-scoring']
}));

// =====================================================================
// Phase 5 — Fix Remaining Issues (convergence loop)
// =====================================================================

const fixRemainingIssues = defineTask('fix-remaining-issues', (args, taskCtx) => ({
  kind: 'agent',
  title: `Fix remaining issues (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer — fix remaining issues',
      task: `Fix ALL remaining issues from the quality scoring for the "Add next opponent to optimizer" feature.

Current score: ${args.currentScore}/${args.targetQuality}
Critical issues: ${JSON.stringify(args.criticalIssues, null, 2)}
Recommendations: ${JSON.stringify(args.recommendations, null, 2)}

Fix every issue listed. Then verify:
1. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short
2. cd "${PROJECT}/frontend" && npx tsc --noEmit
3. cd "${PROJECT}/frontend" && npm run build

CONTEXT — What was expected:
- Backend: SquadPlayer schema in optimization.py has next_opponent and fdr fields
- Backend: optimize_squad endpoint in optimize.py enriches response with fixture data
- Frontend: SquadPlayer interface in types/index.ts has next_opponent and fdr
- Frontend: Optimizer page shows FDR badges for all players

Return JSON: {
  issuesFixed: number,
  fixDetails: [{ issue: string, file: string, fix: string }],
  testsPass: boolean,
  buildPass: boolean,
  allFixed: boolean
}`,
      context: {},
      instructions: [
        'Read files before editing',
        'Fix ALL listed issues',
        'Run verification after fixes',
        'Actually edit files'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allFixed'],
      properties: { allFixed: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'convergence']
}));

// =====================================================================
// Process Orchestration
// =====================================================================

export async function process(inputs, ctx) {
  const {
    targetQuality = 90,
    maxIterations = 3
  } = inputs;

  // ── Phase 1: Implement Backend ──────────────────────────────────
  const backendResult = await ctx.task(implementBackend, {});

  // ── Phase 2: Implement Frontend ─────────────────────────────────
  const frontendResult = await ctx.task(implementFrontend, { backendResult });

  // ── Phase 3: Parallel Verification ──────────────────────────────
  const [backendVerification, frontendVerification] = await ctx.parallel.all([
    () => ctx.task(verifyBackend, {}),
    () => ctx.task(verifyFrontend, {}),
  ]);

  // ── Phase 4: Quality Convergence Loop ───────────────────────────
  let iteration = 0;
  let converged = false;
  let lastScoring = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    const scoring = await ctx.task(qualityScoring, {
      iteration,
      targetQuality,
      backendResult,
      frontendResult,
      backendVerification,
      frontendVerification,
    });

    lastScoring = scoring;
    const score = scoring?.overallScore ?? 0;

    if (score >= targetQuality) {
      converged = true;
    } else if (iteration < maxIterations) {
      await ctx.task(fixRemainingIssues, {
        iteration,
        currentScore: score,
        targetQuality,
        criticalIssues: scoring?.criticalIssues || [],
        recommendations: scoring?.recommendations || [],
      });

      // Re-verify after fixes
      const [reBackend, reFrontend] = await ctx.parallel.all([
        () => ctx.task(verifyBackend, { iteration }),
        () => ctx.task(verifyFrontend, { iteration }),
      ]);
      Object.assign(backendVerification || {}, reBackend || {});
      Object.assign(frontendVerification || {}, reFrontend || {});
    }
  }

  // ── Final Approval ──────────────────────────────────────────────
  await ctx.breakpoint({
    question: `Feature complete. Quality: ${lastScoring?.overallScore}/${targetQuality}. Converged: ${converged}. Approve?`,
    title: 'Next Opponent Feature Complete',
    context: { scoring: lastScoring, converged }
  });

  return {
    success: converged,
    quality: lastScoring?.overallScore,
    iterations: iteration,
    scoring: lastScoring
  };
}
