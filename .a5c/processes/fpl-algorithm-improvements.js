/**
 * @process fpl-algorithm-improvements
 * @description Implement 5 algorithm improvements: Poisson CS, exponential decay, captain modes, multi-window temporal, backtesting framework. Then deploy.
 * @inputs { targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

const PROJECT = '/Users/eyaldavid/fpl picker';

// ============================================================================
// TASK DEFINITIONS
// ============================================================================

// ---------- Phase 1: Quick Win #1 — Poisson CS Model ----------

const poissonCSModel = defineTask('poisson-cs-model', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement Poisson clean sheet probability model',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python data scientist / backend developer',
      task: `Replace the ratio-based clean sheet estimate in fixture_scorer.py with a proper Poisson probability calculation.

CURRENT STATE:
- File: ${PROJECT}/backend/app/prediction/fixture_scorer.py
- Method: _compute_cs_probability_factor() at ~line 232
- Currently uses: cs_prob = CS_PROB_BASE / ratio (simple ratio-based)
- CS_PROB_BASE = 0.30

CHANGES NEEDED:
1. Add "import math" at the top of fixture_scorer.py (for math.exp)
2. Replace _compute_cs_probability_factor() with a Poisson-based model:
   - Compute lambda (expected goals by opponent) from opponent attack strength vs league average
   - P(CS) = e^(-lambda) where lambda = avg_goals_per_match * (opp_attack / league_avg)
   - Use avg_goals_per_match ≈ 1.35 (PL average goals per team per match)
   - Convert P(CS) to a multiplicative factor relative to baseline CS_PROB_BASE
   - Clamp the factor to [0.80, 1.25] (wider than before to reflect Poisson accuracy)
3. Update the CS_PROB_BASE comment to mention Poisson
4. Add constant: AVG_GOALS_PER_MATCH = 1.35

IMPORTANT:
- Read the FULL current file before making changes
- Write ALL changes to the actual files
- Do NOT break existing functionality
- Return JSON summary of changes`,
      context: { projectPath: PROJECT },
      instructions: [
        'Read fixture_scorer.py completely',
        'Implement the Poisson CS model',
        'Write changes to the file',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, changesDescription'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'quick-win-1']
}));

// ---------- Phase 1: Quick Win #2 — Exponential Time Decay ----------

const exponentialDecay = defineTask('exponential-decay', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement exponential time decay for recent form',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python data scientist / backend developer',
      task: `Add exponential time decay to the fixture-aware scorer so recent form is weighted more heavily.

CURRENT STATE:
- File: ${PROJECT}/backend/app/prediction/fixture_scorer.py
- Method: _compute_base_score() at ~line 131
- Currently uses: 50/50 blend of form + points_per_game (PPG)
- "form" in FPL is already a rolling average of last ~6 GWs
- "points_per_game" is the season-long average

CHANGES NEEDED:
1. Modify _compute_base_score() to apply exponential decay weighting:
   - Instead of flat 50/50 form/PPG, use form_weight that varies based on form recency
   - If form > PPG → player is in-form, weight form higher (0.65 form, 0.35 PPG)
   - If form < PPG → player is out-of-form, still weight form higher but less so (0.55 form, 0.45 PPG)
   - This captures the idea that recent performance predicts near-term better
2. Add a new method _compute_form_momentum(player) -> float:
   - Computes form momentum as form / ppg ratio
   - If momentum > 1.3 (hot streak), add a small bonus factor (1.05)
   - If momentum < 0.7 (cold streak), add a small penalty (0.95)
   - Clamp factor to [0.90, 1.10]
3. Apply form_momentum as an additional factor in score_player() after base_score calculation
   but BEFORE the fixture multiplier (so it's multiplicative)

IMPORTANT:
- Read the FULL current file before making changes
- The file may have been modified by a parallel task - read it fresh
- Write ALL changes to the actual file
- Do NOT break existing tests
- Return JSON summary`,
      context: { projectPath: PROJECT },
      instructions: [
        'Read fixture_scorer.py completely',
        'Add _compute_form_momentum method',
        'Modify _compute_base_score for decay',
        'Apply momentum in score_player',
        'Write changes',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, changesDescription'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'quick-win-2']
}));

// ---------- Phase 1: Quick Win #3 — Captain EV vs Ceiling Mode ----------

const captainModes = defineTask('captain-modes', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Add captain EV vs ceiling (differential) mode toggle',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer (Python FastAPI + React/TypeScript)',
      task: `Add a "captain mode" parameter to the captain picker endpoint and frontend UI.

BACKEND CHANGES:

1. File: ${PROJECT}/backend/app/api/schemas/optimization.py
   - In CaptainRequest, add field: mode: str = "safe"  # "safe" | "differential" | "aggressive"
   - The existing "differential" bool field should be kept for backward compat but deprecated
   - Add to CaptainRanking: ceiling_score: float = 0.0 (for aggressive mode display)

2. File: ${PROJECT}/backend/app/api/endpoints/optimize.py
   - In select_captain(), implement three modes:
     a. "safe" (default): rank by expected points (current behavior without differential)
     b. "differential": penalize high ownership (current differential=True behavior)
     c. "aggressive": rank by ceiling = final_score * variance_factor
        - variance_factor based on position: FWD gets 1.3x, MID 1.2x, DEF 1.0x, GKP 0.9x
        - Also boost players with high ICT threat/influence
   - If request.differential is True and mode is "safe", treat as mode="differential" (backward compat)

FRONTEND CHANGES:

3. File: ${PROJECT}/frontend/src/components/TeamSuggestions.tsx
   - Add a mode selector (3 small pill buttons) above the captain rankings:
     - "Safe" (default, green) - highest expected floor
     - "Differential" (yellow) - low ownership picks
     - "Aggressive" (red) - highest ceiling/explosive potential
   - Style: small rounded pills, inline, using existing CSS variables
   - Pass mode to the captain API call

4. File: ${PROJECT}/frontend/src/app/optimizer/page.tsx
   - Add captainMode state (default "safe")
   - Pass captainMode to the captain API mutation
   - Pass it down to TeamSuggestions

5. File: ${PROJECT}/frontend/src/hooks/useFirestore.ts (or wherever captain API is called)
   - Include mode in the captain API request body

IMPORTANT:
- Read ALL affected files completely before making changes
- Write ALL changes to the actual files
- Maintain backward compatibility
- Do NOT break existing tests
- Return JSON summary`,
      context: { projectPath: PROJECT },
      instructions: [
        'Read all affected files',
        'Implement backend mode parameter',
        'Implement frontend mode selector UI',
        'Wire up the mode in API calls',
        'Write all changes',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, changesDescription'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fullstack', 'quick-win-3']
}));

// ---------- Phase 2: Medium #4 — Multi-Window Temporal Features ----------

const multiWindowTemporal = defineTask('multi-window-temporal', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement multi-window temporal features (rolling 3/5/10 GW averages)',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python data scientist / backend developer',
      task: `Implement multi-window temporal features using rolling averages over 3, 5, and 10 match windows.

CONTEXT:
- The FPL API provides player history via get_player_history(player_id) -> list[PlayerHistory]
- PlayerHistory model (${PROJECT}/backend/app/data/models.py ~line 191) has fields:
  total_points, minutes, goals_scored, assists, clean_sheets, bonus, bps, influence, creativity, threat, expected_goals, expected_assists, expected_goal_involvements, expected_goals_conceded, round (gameweek)
- The FPL client (${PROJECT}/backend/app/data/fpl_client.py) has get_player_history(player_id) method

CHANGES NEEDED:

1. Create new file: ${PROJECT}/backend/app/prediction/temporal.py
   - Class TemporalFeatures with method: async def compute_windows(self, player_id: int) -> dict
   - Fetches player history, sorts by round descending
   - Computes rolling averages for windows [3, 5, 10]:
     - points_per_game, minutes, goals+assists, xG, xA, xGI, clean_sheets (for DEF/GKP), threat, creativity, influence, bonus
   - Returns dict like:
     {
       "window_3": { "ppg": 5.2, "xg": 0.4, ... },
       "window_5": { "ppg": 4.8, ... },
       "window_10": { "ppg": 4.5, ... },
       "trend": "improving" | "declining" | "stable"  // based on window_3 vs window_10 PPG
     }

2. Modify ${PROJECT}/backend/app/prediction/fixture_scorer.py:
   - Import TemporalFeatures
   - Add optional temporal_data parameter to score_player()
   - If temporal_data is provided, blend it into base_score:
     - window_3 PPG gets 50% weight, window_5 gets 30%, window_10 gets 20%
     - This replaces the simple form/PPG blend when temporal data is available
   - Add a trend bonus: "improving" → 1.05, "declining" → 0.95, "stable" → 1.0

3. Modify score_squad() in fixture_scorer.py:
   - Before scoring each player, fetch temporal data (batch if possible)
   - Pass temporal_data to score_player()
   - Handle failures gracefully (if history fetch fails, fall back to current base_score)

IMPORTANT:
- Read ALL current files before making changes
- The fixture_scorer.py may have been modified by earlier tasks — read it FRESH
- Make temporal data OPTIONAL — existing code paths must still work without it
- Write ALL changes to the actual files
- Return JSON summary`,
      context: { projectPath: PROJECT },
      instructions: [
        'Read current fixture_scorer.py and fpl_client.py',
        'Create temporal.py module',
        'Integrate temporal features into scorer',
        'Make it optional/graceful',
        'Write all changes',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, filesCreated, changesDescription'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' }, filesCreated: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'medium-4']
}));

// ---------- Phase 2: Medium #5 — Backtesting Framework ----------

const backtestingFramework = defineTask('backtesting-framework', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build backtesting framework to validate scoring against historical data',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python data scientist / backend developer',
      task: `Build out the backtesting framework. The endpoint stub exists but returns zeros.

CURRENT STATE:
- Stub endpoint: ${PROJECT}/backend/app/api/endpoints/predict.py line 245
- Schemas: ${PROJECT}/backend/app/api/schemas/prediction.py (BacktestRequest, BacktestResponse, BacktestGameweekResult)
- FPL client has: get_player_history(player_id) -> list[PlayerHistory] per player
- Fixture scorer: ${PROJECT}/backend/app/prediction/fixture_scorer.py

CHANGES NEEDED:

1. Create new file: ${PROJECT}/backend/app/prediction/backtester.py
   - Class Backtester with method:
     async def run_backtest(self, model: str, gw_start: int, gw_end: int) -> dict
   - For each gameweek in range:
     a. Get all players and their history up to that GW
     b. Use the fixture scorer to predict scores for the next GW
     c. Compare predicted vs actual (from history[gw+1])
     d. Compute MAE (mean absolute error) for that GW
     e. Track cumulative predicted vs actual points
   - Support model="fixture_scorer" (our main scorer)
   - Return results matching BacktestResponse schema

2. Modify ${PROJECT}/backend/app/api/endpoints/predict.py:
   - Replace the stub run_backtest() endpoint with real implementation
   - Import and use the Backtester class
   - Add error handling for invalid GW ranges

3. Update BacktestResponse schema in prediction.py to add:
   - r_squared: float = 0.0  (correlation metric)
   - top_captain_accuracy: float = 0.0  (% of GWs where our top captain pick was in actual top 3)

IMPORTANT:
- Read ALL current files before making changes
- The backtester should work with historical data available from the FPL API
- Handle edge cases: players who didn't play, missing data, GW ranges
- This is the most complex task — take your time and get it right
- Write ALL changes to the actual files
- Return JSON summary`,
      context: { projectPath: PROJECT },
      instructions: [
        'Read current predict.py, prediction.py schemas, fixture_scorer.py, fpl_client.py',
        'Create backtester.py module',
        'Wire up the endpoint',
        'Handle edge cases',
        'Write all changes',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, filesCreated, changesDescription'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' }, filesCreated: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'medium-5']
}));

// ---------- Phase 3: Testing ----------

const runTests = defineTask('run-tests', (args, taskCtx) => ({
  kind: 'agent',
  title: `Run all backend tests and fix failures (iteration ${args.iteration || 1})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python test engineer',
      task: `Run all backend tests and fix any failures.

Steps:
1. Run: cd "${PROJECT}/backend" && python3 -m pytest tests/ -v 2>&1
2. If any tests FAIL:
   - Read the failing test file and the source file it tests
   - Fix the source code (not the tests) unless the test expectations are clearly wrong
   - Re-run tests to verify the fix
   - Repeat until all tests pass
3. If all tests pass, run TypeScript check: cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
4. If TypeScript errors, fix them

Previous iteration results: ${JSON.stringify(args.previousResult || 'first run')}

IMPORTANT:
- Actually RUN the tests, don't just read them
- Fix code, not tests (unless tests have wrong expectations from old behavior)
- The fixture_scorer.py has been modified with: Poisson CS, exponential decay, form momentum, temporal features, captain modes
- Write ALL fixes to the actual files
- Return JSON: { allTestsPassed: boolean, testsRun: number, failures: [...], fixes: [...], typescriptOk: boolean }`,
      context: { iteration: args.iteration },
      instructions: ['Run pytest', 'Fix failures', 'Run tsc', 'Fix TS errors', 'Return results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allTestsPassed'],
      properties: { allTestsPassed: { type: 'boolean' }, testsRun: { type: 'number' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['testing', `iteration-${args.iteration || 1}`]
}));

// ---------- Phase 4: Deploy ----------

const deployBackend = defineTask('deploy-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deploy backend to Cloud Run',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Deploy the FPL Picker backend to Google Cloud Run.

Step 1 - Deploy:
cd "${PROJECT}/backend" && gcloud run deploy fpl-picker-backend --source . --region us-east1 --allow-unauthenticated --project fpl-picker-app --quiet

Step 2 - Verify health:
curl -s https://fpl-picker-backend-567427318686.us-east1.run.app/api/data/health

Step 3 - Test captain endpoint:
curl -s -X POST 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/optimize/captain' -H 'Content-Type: application/json' -d '{"player_ids": [291,328,357,285,352,6,283,355,370,233,351]}'

Step 4 - Test captain with mode:
curl -s -X POST 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/optimize/captain' -H 'Content-Type: application/json' -d '{"player_ids": [291,328,357,285,352,6,283,355,370,233,351], "mode": "aggressive"}'

Return JSON: { deployed: boolean, healthOk: boolean, captainOk: boolean, captainModeOk: boolean }`,
      context: {},
      instructions: ['Deploy', 'Verify health', 'Test endpoints', 'Return results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['deployed'],
      properties: { deployed: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deploy', 'backend']
}));

const deployFrontend = defineTask('deploy-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build and deploy frontend to Firebase',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Build and deploy the FPL Picker frontend to Firebase Hosting.

Step 1 - Build:
cd "${PROJECT}/frontend" && npm run build

Step 2 - Deploy:
cd "${PROJECT}" && firebase deploy --only hosting --project fpl-picker-app

Step 3 - Verify:
curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer'

Return JSON: { built: boolean, deployed: boolean, httpStatus: number }`,
      context: {},
      instructions: ['Build', 'Deploy to Firebase', 'Verify', 'Return results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['deployed'],
      properties: { deployed: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deploy', 'frontend']
}));

// ---------- Phase 5: Quality Verification ----------

const qualityVerification = defineTask('quality-verification', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Final quality verification of all 5 improvements',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior QA engineer',
      task: `Verify all 5 algorithm improvements are correctly implemented and deployed.

Check each improvement:

1. POISSON CS MODEL:
   - Read ${PROJECT}/backend/app/prediction/fixture_scorer.py
   - Verify _compute_cs_probability_factor uses math.exp(-lambda) Poisson formula
   - Verify AVG_GOALS_PER_MATCH constant exists

2. EXPONENTIAL TIME DECAY:
   - Verify _compute_base_score has form-weighted blending (not flat 50/50)
   - Verify _compute_form_momentum method exists
   - Verify momentum is applied in score_player

3. CAPTAIN MODES:
   - Verify CaptainRequest has mode field in schemas
   - Verify select_captain handles "safe", "differential", "aggressive"
   - Verify frontend has mode selector UI in TeamSuggestions.tsx
   - Test the deployed captain endpoint with mode parameter

4. MULTI-WINDOW TEMPORAL:
   - Verify ${PROJECT}/backend/app/prediction/temporal.py exists
   - Verify TemporalFeatures class with compute_windows method
   - Verify fixture_scorer integrates temporal_data

5. BACKTESTING FRAMEWORK:
   - Verify ${PROJECT}/backend/app/prediction/backtester.py exists
   - Verify the /backtest endpoint is no longer a stub
   - Test: curl -s -X POST 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/predict/backtest' -H 'Content-Type: application/json' -d '{"model": "fixture_scorer", "gw_start": 1, "gw_end": 5}'

Score each 0-20 (total 0-100).

Return JSON: { overallScore: number, scores: { poisson: n, decay: n, captain: n, temporal: n, backtest: n }, issues: [...], summary: string }`,
      context: { ...args },
      instructions: ['Verify each improvement', 'Score each', 'Test deployed endpoints'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore', 'summary'],
      properties: { overallScore: { type: 'number' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'final']
}));

// ============================================================================
// PROCESS
// ============================================================================

export async function process(inputs, ctx) {
  const {
    targetQuality = 85,
    maxIterations = 3
  } = inputs;

  // Phase 1: Quick Wins (1 & 2 in parallel, then 3)
  // Tasks 1 & 2 both modify fixture_scorer.py so run sequentially
  const poissonResult = await ctx.task(poissonCSModel, { projectPath: PROJECT });
  const decayResult = await ctx.task(exponentialDecay, { projectPath: PROJECT });

  // Captain modes touches different files (schemas, optimize.py, frontend) — can run in parallel with nothing
  const captainResult = await ctx.task(captainModes, { projectPath: PROJECT });

  // Phase 2: Medium effort (sequential since #4 modifies fixture_scorer.py again)
  const temporalResult = await ctx.task(multiWindowTemporal, { projectPath: PROJECT });
  const backtestResult = await ctx.task(backtestingFramework, { projectPath: PROJECT });

  // Phase 3: Test convergence loop
  let iteration = 0;
  let testsOk = false;
  let lastTestResult = null;

  while (iteration < maxIterations && !testsOk) {
    iteration++;
    const testResult = await ctx.task(runTests, {
      iteration,
      previousResult: lastTestResult
    });
    lastTestResult = testResult;
    testsOk = testResult?.allTestsPassed === true;
  }

  // Breakpoint if tests still failing
  if (!testsOk) {
    await ctx.breakpoint({
      question: `Tests still failing after ${iteration} iterations. Last result: ${JSON.stringify(lastTestResult?.failures || [])}. Continue or abort?`,
      title: 'Test Failures',
      context: {}
    });
  }

  // Phase 4: Deploy (sequential — backend first, then frontend)
  const deployBackResult = await ctx.task(deployBackend, {});
  const deployFrontResult = await ctx.task(deployFrontend, {});

  // Phase 5: Quality verification
  const quality = await ctx.task(qualityVerification, {
    targetQuality,
    deployResults: { backend: deployBackResult, frontend: deployFrontResult }
  });

  const finalScore = quality?.overallScore ?? 0;

  // Final approval
  await ctx.breakpoint({
    question: `Quality: ${finalScore}/${targetQuality}. Summary: ${quality?.summary || 'N/A'}. Issues: ${JSON.stringify(quality?.issues || [])}. Approve?`,
    title: 'Final Review',
    context: {}
  });

  return {
    success: finalScore >= targetQuality,
    quality: finalScore,
    iterations: iteration,
    improvements: {
      poisson: poissonResult,
      decay: decayResult,
      captain: captainResult,
      temporal: temporalResult,
      backtest: backtestResult
    },
    deploy: { backend: deployBackResult, frontend: deployFrontResult },
    qualityReport: quality
  };
}
