/**
 * @process fpl-team-management-refactor
 * @description Refactor FPL Picker to pure team management focus: remove unused modules (transfers,
 *              predictions, players), simplify dashboard, add next-opponent fixtures display,
 *              and implement team suggestions (substitute swaps + transfer recommendations).
 * @inputs { projectName: string, targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number, artifacts: object }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

// ============================================================================
// MAIN PROCESS
// ============================================================================

export async function process(inputs, ctx) {
  const {
    projectName = 'fpl-picker',
    targetQuality = 85,
    maxIterations = 3
  } = inputs;

  // ==========================================================================
  // PHASE 1: PLANNING
  // ==========================================================================

  const plan = await ctx.task(planningTask, {
    projectName,
    scope: inputs.scope
  });

  await ctx.breakpoint({
    question: 'Review the refactoring plan. Approve to proceed with implementation?',
    title: 'Refactoring Plan Review',
    context: {
      runId: ctx.runId,
      files: [
        { path: `tasks/${plan.effectId}/result.json`, format: 'code', language: 'json' }
      ]
    }
  });

  // ==========================================================================
  // PHASE 2: CLEANUP - Remove unused modules
  // ==========================================================================

  const cleanup = await ctx.task(cleanupTask, {
    projectName,
    plan
  });

  // Verify cleanup worked
  const cleanupVerification = await ctx.task(verifyCleanupTask, {
    projectName,
    cleanup
  });

  await ctx.breakpoint({
    question: `Cleanup complete. Removed modules verified: ${cleanupVerification.verified ? 'YES' : 'NO'}. Continue to next-opponent feature?`,
    title: 'Cleanup Verification',
    context: {
      runId: ctx.runId
    }
  });

  // ==========================================================================
  // PHASE 3: NEXT OPPONENT FEATURE
  // ==========================================================================

  // 3a: Backend - next opponent endpoint
  const nextOpponentBackend = await ctx.task(nextOpponentBackendTask, {
    projectName,
    plan
  });

  // 3b: Frontend - next fixture column + fixtures section
  const nextOpponentFrontend = await ctx.task(nextOpponentFrontendTask, {
    projectName,
    plan,
    backendResult: nextOpponentBackend
  });

  // 3c: Verify next opponent feature
  const nextOpponentVerification = await ctx.task(verifyNextOpponentTask, {
    projectName,
    backend: nextOpponentBackend,
    frontend: nextOpponentFrontend
  });

  await ctx.breakpoint({
    question: `Next-opponent feature implemented. Verified: ${nextOpponentVerification.verified ? 'YES' : 'NO'}. Continue to team suggestions?`,
    title: 'Next Opponent Verification',
    context: {
      runId: ctx.runId
    }
  });

  // ==========================================================================
  // PHASE 4: TEAM SUGGESTIONS (Subs + Transfers)
  // ==========================================================================

  // 4a: Backend - suggestion endpoints
  const suggestionsBackend = await ctx.task(suggestionsBackendTask, {
    projectName,
    plan
  });

  // 4b: Frontend - suggestions UI
  const suggestionsFrontend = await ctx.task(suggestionsFrontendTask, {
    projectName,
    plan,
    backendResult: suggestionsBackend
  });

  // 4c: Verify suggestions feature
  const suggestionsVerification = await ctx.task(verifySuggestionsTask, {
    projectName,
    backend: suggestionsBackend,
    frontend: suggestionsFrontend
  });

  await ctx.breakpoint({
    question: `Suggestions feature implemented. Verified: ${suggestionsVerification.verified ? 'YES' : 'NO'}. Continue to final quality check?`,
    title: 'Suggestions Verification',
    context: {
      runId: ctx.runId
    }
  });

  // ==========================================================================
  // PHASE 5: QUALITY CONVERGENCE LOOP
  // ==========================================================================

  let iteration = 0;
  let currentQuality = 0;
  let converged = false;
  const iterationResults = [];

  while (iteration < maxIterations && !converged) {
    iteration++;

    // Run quality checks
    const [frontendCheck, backendCheck, integrationCheck] = await ctx.parallel.all([
      () => ctx.task(frontendQualityCheckTask, { projectName, iteration }),
      () => ctx.task(backendQualityCheckTask, { projectName, iteration }),
      () => ctx.task(integrationCheckTask, { projectName, iteration })
    ]);

    // Agent scoring
    const qualityScore = await ctx.task(qualityScoringTask, {
      projectName,
      iteration,
      frontendCheck,
      backendCheck,
      integrationCheck,
      targetQuality
    });

    currentQuality = qualityScore.overallScore || 0;

    iterationResults.push({
      iteration,
      quality: currentQuality,
      frontendCheck,
      backendCheck,
      integrationCheck,
      qualityScore
    });

    if (currentQuality >= targetQuality) {
      converged = true;
    } else if (iteration < maxIterations) {
      // Fix issues found
      const fixes = await ctx.task(applyFixesTask, {
        projectName,
        iteration,
        qualityScore,
        frontendCheck,
        backendCheck,
        integrationCheck
      });

      await ctx.breakpoint({
        question: `Quality iteration ${iteration}: ${currentQuality}/${targetQuality}. Fixes applied. Continue?`,
        title: `Quality Iteration ${iteration}`,
        context: { runId: ctx.runId }
      });
    }
  }

  // ==========================================================================
  // PHASE 6: FINAL REVIEW
  // ==========================================================================

  const finalReview = await ctx.task(finalReviewTask, {
    projectName,
    iterationResults,
    converged,
    currentQuality,
    targetQuality
  });

  await ctx.breakpoint({
    question: `Implementation complete. Quality: ${currentQuality}/${targetQuality}. ${finalReview.verdict || 'Ready for review.'}. Approve?`,
    title: 'Final Review',
    context: { runId: ctx.runId }
  });

  return {
    success: converged,
    iterations: iteration,
    finalQuality: currentQuality,
    targetQuality,
    converged,
    iterationResults,
    finalReview,
    artifacts: {
      plan: 'artifacts/plan.md',
      finalReport: 'artifacts/final-report.md'
    }
  };
}

// ============================================================================
// TASK DEFINITIONS
// ============================================================================

export const planningTask = defineTask('plan-refactor', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Plan team management refactor',
  description: 'Create detailed plan for removing unused modules, adding next-opponent and team suggestions features',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack architect specializing in Next.js and FastAPI',
      task: `Create a detailed implementation plan for refactoring the FPL Picker app to focus purely on team management. The app uses Next.js 15 (App Router) frontend and FastAPI backend.

SCOPE:
1. CLEANUP: Remove transfers page (/transfers), predictions page (/predictions), players page (/players) from frontend navigation and pages. Remove related Quick Actions from dashboard. Keep backend data endpoints (players, teams, fixtures, gameweeks) since they're used by the optimizer. Remove predict, transfers, chips routers from backend.
2. DASHBOARD SIMPLIFICATION: Remove Quick Actions for predictions/transfers/players. Keep Optimize Squad action. Keep stats cards and top picks section. Update messaging to focus on team management.
3. NEXT OPPONENT: Add "Next Fixture" column to the squad results table showing opponent + FDR difficulty badge. Add a dedicated "Upcoming Fixtures" section below squad results showing all 15 players' next 5 fixtures with FDR color coding.
4. TEAM SUGGESTIONS: After importing a squad (screenshot), show substitute recommendations (which bench players should start) and transfer recommendations (which players to sell and who to buy). Use the existing optimization engine to power suggestions.

Existing architecture:
- Frontend: Next.js 15, React 19, TanStack Query, Tailwind, Recharts, Zustand, Axios
- Backend: FastAPI, PuLP (ILP), DEAP (GA), scikit-learn, XGBoost
- Existing endpoints: /data/players, /data/teams, /data/fixtures, /data/gameweeks, /optimize/squad, /squad-import/screenshot
- Navigation component at /frontend/src/components/Navigation.tsx
- Types at /frontend/src/types/index.ts
- API client at /frontend/src/lib/api-client.ts
- Hooks at /frontend/src/hooks/useApi.ts`,
      context: { projectName: args.projectName, scope: args.scope },
      instructions: [
        'List every file that needs to be modified or deleted',
        'For each change, describe what exactly needs to happen',
        'Consider data flow: what backend data do the new features need?',
        'Plan the suggestion algorithm: how to determine best subs and transfers',
        'Identify FPL API data needed for next-opponent (fixtures endpoint already exists)',
        'Ensure no breaking changes to working optimizer flow'
      ],
      outputFormat: 'JSON with phases (array of {name, steps: array of {file, action, description}}), risks (array), dependencies (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['phases'],
      properties: {
        phases: { type: 'array' },
        risks: { type: 'array' },
        dependencies: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['planning']
}));

export const cleanupTask = defineTask('cleanup-modules', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Remove unused modules (transfers, predictions, players)',
  description: 'Delete frontend pages, remove nav items, clean up backend routers, simplify dashboard',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer',
      task: `Remove unused modules from the FPL Picker app. Perform ALL of the following changes:

FRONTEND CHANGES:
1. Navigation.tsx: Remove Players, Predictions, Transfers from navItems array. Keep only Dashboard and Optimizer. Remove unused lucide imports (Users, TrendingUp, ArrowLeftRight).
2. Delete pages: /frontend/src/app/players/ (entire directory), /frontend/src/app/predictions/ (entire directory), /frontend/src/app/transfers/ (entire directory)
3. Dashboard page.tsx: Remove Quick Actions for "View Predictions", "Plan Transfers", "Explore Players". Keep only "Optimize Squad". Remove "View all" link pointing to /players. Update hero text to focus on team management. Remove unused imports.
4. hooks/useApi.ts: Remove hooks: useBatchPredict, usePredictions, useTransferPlan, useTransferRecommendations, useChipStrategy. Keep: usePlayers, usePlayer, useTeams, useGameweeks, useFixtures, useModels (if used), useOptimize, useScreenshotImport, useRefreshData.
5. lib/api-client.ts: Remove methods: predictPoints, batchPredict, getModels, recommendTransfers, planTransfers, chipStrategy. Keep: getPlayers, getPlayer, getFixtures, getTeams, getGameweeks, refreshData, optimizeSquad, selectCaptain, importScreenshot.
6. types/index.ts: Remove types: Prediction, PredictionRequest, BatchPredictRequest, BatchPredictResult, TransferMove, TransferPlan, TransferPlanRequest, TransferRecommendation, TransferRecommendationRequest, ChipType, ChipRecommendation, ChipStrategyRequest, ChipStrategyResult. Keep all Player, Optimization, MatchedPlayer, and data types.

BACKEND CHANGES:
7. router.py: Remove predict, transfers, chips router includes. Keep: health, data, optimize, squad_import.
8. Do NOT delete the backend endpoint files yet (predict.py, transfers.py, chips.py) - just disconnect them from the router.

Working directory: /Users/eyaldavid/fpl picker
IMPORTANT: Actually perform all file edits and deletions. Return summary of all changes made.`,
      context: { projectName: args.projectName },
      instructions: [
        'Edit Navigation.tsx to remove Players, Predictions, Transfers nav items',
        'Delete the three page directories',
        'Edit dashboard page.tsx to remove unused quick actions and links',
        'Edit useApi.ts to remove unused hooks',
        'Edit api-client.ts to remove unused methods',
        'Edit types/index.ts to remove unused types',
        'Edit router.py to remove predict, transfers, chips routers',
        'Return a summary of all changes'
      ],
      outputFormat: 'JSON with filesModified (array), filesDeleted (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'filesDeleted', 'summary'],
      properties: {
        filesModified: { type: 'array', items: { type: 'string' } },
        filesDeleted: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['cleanup', 'frontend', 'backend']
}));

export const verifyCleanupTask = defineTask('verify-cleanup', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify cleanup was performed correctly',
  description: 'Check that removed modules are gone, app compiles, and remaining features work',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify the cleanup of the FPL Picker app was done correctly:
1. Check Navigation.tsx only has Dashboard and Optimizer nav items
2. Check that /players, /predictions, /transfers page directories are deleted
3. Check dashboard page.tsx has no links to removed pages
4. Check router.py only includes health, data, optimize, squad_import routers
5. Check that the Next.js frontend compiles without errors (run: cd "/Users/eyaldavid/fpl picker/frontend" && npx next build --no-lint 2>&1 | tail -20)
6. Check the backend starts correctly (attempt import of app.main)

Return verified: true/false and any issues found.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read all modified files to verify changes',
        'Check for stale imports or references to deleted modules',
        'Try building the frontend',
        'Report any issues'
      ],
      outputFormat: 'JSON with verified (boolean), issues (array of strings), checks (array of {name, passed, details})'
    },
    outputSchema: {
      type: 'object',
      required: ['verified'],
      properties: {
        verified: { type: 'boolean' },
        issues: { type: 'array', items: { type: 'string' } },
        checks: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'cleanup']
}));

export const nextOpponentBackendTask = defineTask('next-opponent-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement next-opponent backend endpoint',
  description: 'Create backend endpoint to get next fixtures for a list of players with FDR ratings',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python/FastAPI developer',
      task: `Create a backend endpoint for the FPL Picker app that returns next fixtures for squad players.

Working directory: /Users/eyaldavid/fpl picker

Create a new endpoint in the existing optimize.py or create a new file at backend/app/api/endpoints/fixtures_analysis.py:

POST /api/fixtures/squad-fixtures
Request body: { "player_ids": [1,2,3,...], "num_gameweeks": 5 }
Response: {
  "fixtures": {
    "<player_id>": [
      {
        "gameweek": 20,
        "opponent_team_id": 5,
        "opponent_name": "Arsenal",
        "opponent_short_name": "ARS",
        "is_home": true,
        "difficulty": 4,
        "kickoff_time": "2025-01-18T15:00:00Z"
      }
    ]
  },
  "teams": { "<team_id>": { "name": "...", "short_name": "..." } }
}

Implementation:
1. Read the existing data models in backend/app/data/models.py and fpl_client.py to understand Fixture and Team models
2. Use get_fpl_client() to fetch fixtures and teams
3. For each player_id, look up their team_id from the players data
4. Find upcoming fixtures for that team in the next N gameweeks
5. Include the opponent team name and FDR (fixture difficulty rating)
6. Register the new router in backend/app/api/router.py

Also add the corresponding frontend types to /frontend/src/types/index.ts:
- SquadFixturesRequest: { player_ids: number[], num_gameweeks?: number }
- PlayerFixture: { gameweek: number, opponent_team_id: number, opponent_name: string, opponent_short_name: string, is_home: boolean, difficulty: number, kickoff_time: string }
- SquadFixturesResponse: { fixtures: Record<string, PlayerFixture[]>, teams: Record<string, { name: string, short_name: string }> }

Add API client method and React Query hook too.

IMPORTANT: Actually write all the code. Return summary of files created/modified.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read existing models and fpl_client to understand data structures',
        'Create the endpoint with proper Pydantic schemas',
        'Register in router.py',
        'Add frontend types, API client method, and hook',
        'Return files modified/created'
      ],
      outputFormat: 'JSON with filesCreated (array), filesModified (array), endpoints (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'filesModified', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        endpoints: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'next-opponent']
}));

export const nextOpponentFrontendTask = defineTask('next-opponent-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement next-opponent frontend UI',
  description: 'Add next fixture column to squad table and dedicated fixtures section',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/Next.js developer with Tailwind expertise',
      task: `Add next-opponent UI to the FPL Picker optimizer page.

Working directory: /Users/eyaldavid/fpl picker

After optimization results are shown OR after a squad is imported via screenshot, display:

1. SQUAD TABLE COLUMN: Add a "Next" column to the Full Squad table in optimizer/page.tsx. Show:
   - Opponent short name (e.g., "ARS")
   - (H) or (A) for home/away
   - FDR difficulty badge with color coding:
     - FDR 1: bg-green-600 (very easy)
     - FDR 2: bg-green-500 (easy)
     - FDR 3: bg-yellow-500 (medium)
     - FDR 4: bg-orange-500 (hard)
     - FDR 5: bg-red-500 (very hard)

2. FIXTURES OVERVIEW SECTION: Add a new card below the squad table titled "Upcoming Fixtures". Show a grid/table of all 15 squad players with their next 5 gameweeks:
   - Rows: players (grouped by position)
   - Columns: next 5 gameweeks (GW number as header)
   - Cells: opponent short name + FDR color background
   - This is a classic FPL fixture difficulty ticker

3. AUTO-FETCH: When optimization results arrive or squad is imported, automatically fetch fixtures for all player IDs using the useSquadFixtures hook (or call the API via mutation).

Use the SquadFixturesResponse type and useSquadFixtures hook that were created in the backend step.

Design should match the existing dark theme with fpl-card, fpl-table, fpl-badge styling.

IMPORTANT: Actually write all the code changes. Read the current optimizer page first.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read the current optimizer/page.tsx',
        'Add fixture fetching logic when results/import arrive',
        'Add Next column to squad table',
        'Create FixtureTicker component for the upcoming fixtures grid',
        'Style with existing Tailwind classes and FPL theme',
        'Return files modified/created'
      ],
      outputFormat: 'JSON with filesCreated (array), filesModified (array), components (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        components: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'next-opponent']
}));

export const verifyNextOpponentTask = defineTask('verify-next-opponent', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify next-opponent feature',
  description: 'Check backend endpoint works and frontend renders correctly',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify the next-opponent feature in the FPL Picker app:
1. Check the backend endpoint schema is correct and registered
2. Check the frontend optimizer page has the Next column in the squad table
3. Check the FixtureTicker component exists and renders fixture difficulty grid
4. Check the frontend compiles (cd "/Users/eyaldavid/fpl picker/frontend" && npx next build --no-lint 2>&1 | tail -30)
5. Check for any TypeScript errors or missing imports
6. Fix any issues found

Return verified: true/false and any issues.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read all new/modified files',
        'Verify imports and type safety',
        'Try building frontend',
        'Fix any compilation errors',
        'Report status'
      ],
      outputFormat: 'JSON with verified (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['verified'],
      properties: {
        verified: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'next-opponent']
}));

export const suggestionsBackendTask = defineTask('suggestions-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement team suggestions backend',
  description: 'Create endpoints for substitute recommendations and transfer suggestions',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python/FastAPI developer with FPL domain knowledge',
      task: `Create backend endpoints for team suggestions in the FPL Picker app.

Working directory: /Users/eyaldavid/fpl picker

Create a new file: backend/app/api/endpoints/suggestions.py with two endpoints:

1. POST /api/suggestions/substitutes
Request: { "squad_player_ids": [15 player IDs], "formation": "4-4-2" }
Response: {
  "suggestions": [
    {
      "bench_player_id": 123,
      "bench_player_name": "Player A",
      "bench_player_position": "MID",
      "bench_predicted_points": 5.2,
      "starter_player_id": 456,
      "starter_player_name": "Player B",
      "starter_player_position": "MID",
      "starter_predicted_points": 3.1,
      "point_gain": 2.1,
      "reason": "Higher predicted points, favorable fixture"
    }
  ]
}

Algorithm:
- Get predictions for all 15 squad players using the existing prediction engine
- Get next fixture difficulty for each player
- Identify bench players who are predicted to outscore a starter in the same position (or a position that fits the formation)
- Rank by point gain
- Include reason based on fixture difficulty and form

2. POST /api/suggestions/transfers
Request: { "squad_player_ids": [15 player IDs], "budget_remaining": 5, "free_transfers": 1 }
Response: {
  "suggestions": [
    {
      "player_out_id": 123,
      "player_out_name": "Player A",
      "player_out_position": "MID",
      "player_out_price": 75,
      "player_out_predicted": 2.1,
      "player_in_id": 456,
      "player_in_name": "Player B",
      "player_in_position": "MID",
      "player_in_price": 80,
      "player_in_predicted": 6.5,
      "point_gain": 4.4,
      "net_cost": 5,
      "reason": "Much higher predicted points, easier upcoming fixtures"
    }
  ],
  "total_point_gain": 4.4,
  "total_cost_change": 5,
  "transfers_used": 1
}

Algorithm:
- Get predictions for all squad players
- For each squad player, find better alternatives in the same position from the full player pool
- Consider: predicted points, fixture difficulty (next 3 GWs), form, price, ownership
- Rank transfers by point gain per transfer
- Respect budget constraints
- Limit to free_transfers count

Read the existing prediction engine at backend/app/prediction/ and optimization at backend/app/optimization/ to understand how predictions work. Use the same prediction logic.

Also create schemas at backend/app/api/schemas/suggestions.py.
Register the router in backend/app/api/router.py.
Add frontend types, API client methods, and hooks.

IMPORTANT: Actually write all code. Return summary.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read prediction and optimization engines to understand existing logic',
        'Create suggestion algorithms',
        'Create Pydantic schemas',
        'Register router',
        'Add frontend types, API methods, hooks',
        'Return files modified/created'
      ],
      outputFormat: 'JSON with filesCreated (array), filesModified (array), endpoints (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'filesModified', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        endpoints: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'suggestions']
}));

export const suggestionsFrontendTask = defineTask('suggestions-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Implement team suggestions UI',
  description: 'Add substitute and transfer suggestion sections to optimizer page',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/Next.js developer with Tailwind and UX expertise',
      task: `Add team suggestions UI to the FPL Picker optimizer page.

Working directory: /Users/eyaldavid/fpl picker

After a squad is imported via screenshot (or after optimization), show a "Team Suggestions" section with two tabs:

1. SUBSTITUTE SUGGESTIONS TAB:
- Header: "Recommended Substitutions"
- Show a list of recommended bench-to-starter swaps
- Each card shows:
  - Arrow from bench player to starter (swap visual)
  - Both player names, positions, predicted points
  - Point gain highlighted in green
  - Reason text
  - FDR badges for both players' next fixtures

2. TRANSFER SUGGESTIONS TAB:
- Header: "Recommended Transfers"
- Controls: budget remaining input, free transfers selector (1-5)
- Show a list of recommended sell/buy transfers
- Each card shows:
  - OUT player: name, position, price, predicted points, FDR
  - IN player: name, position, price, predicted points, FDR
  - Point gain, net cost change
  - Reason text
- Summary bar: total point gain, total cost change, transfers used

3. AUTO-FETCH: When squad is imported or optimized, auto-fetch both substitute and transfer suggestions.

Create a TeamSuggestions component (or inline in optimizer page).
Use existing hooks for useSubstituteSuggestions and useTransferSuggestions.
Style: dark theme, fpl-card, fpl-badge, match existing design system.

IMPORTANT: Actually write all code. Read current optimizer page first.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read current optimizer page',
        'Create suggestion UI components',
        'Add tab switching between subs and transfers',
        'Style with existing design system',
        'Auto-fetch when squad data is available',
        'Return files modified/created'
      ],
      outputFormat: 'JSON with filesCreated (array), filesModified (array), components (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        components: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'suggestions']
}));

export const verifySuggestionsTask = defineTask('verify-suggestions', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify suggestions feature',
  description: 'Check suggestions endpoints and UI work correctly',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify the team suggestions feature in the FPL Picker app:
1. Check backend schemas and endpoints are registered
2. Check frontend types, API client, and hooks are complete
3. Check optimizer page has the suggestions section
4. Build the frontend: cd "/Users/eyaldavid/fpl picker/frontend" && npx next build --no-lint 2>&1 | tail -30
5. Fix any issues found (compilation errors, missing imports, type mismatches)

Return verified: true/false and any issues.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read all new/modified files',
        'Verify complete data flow from backend to frontend',
        'Try building',
        'Fix issues',
        'Report status'
      ],
      outputFormat: 'JSON with verified (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['verified'],
      properties: {
        verified: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'suggestions']
}));

export const frontendQualityCheckTask = defineTask('frontend-quality-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend quality check',
  description: 'Build frontend and check for errors',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Run quality checks on the FPL Picker frontend:
1. Build: cd "/Users/eyaldavid/fpl picker/frontend" && npx next build --no-lint 2>&1 | tail -40
2. Check for unused imports or variables
3. Verify all pages load without errors
4. Check navigation only shows Dashboard and Optimizer
5. Verify optimizer page has all new sections (import, results, fixtures, suggestions)
Fix any issues found.`,
      context: { projectName: args.projectName, iteration: args.iteration },
      instructions: ['Build frontend', 'Fix compilation errors', 'Check completeness'],
      outputFormat: 'JSON with passed (boolean), buildSuccess (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'buildSuccess'],
      properties: {
        passed: { type: 'boolean' },
        buildSuccess: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'frontend', `iteration-${args.iteration}`]
}));

export const backendQualityCheckTask = defineTask('backend-quality-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Backend quality check',
  description: 'Verify backend imports and endpoint registration',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Run quality checks on the FPL Picker backend:
1. Check app imports: cd "/Users/eyaldavid/fpl picker" && python -c "from backend.app.main import app; print('OK')" 2>&1
2. Verify router.py has correct routers registered
3. Check new endpoint schemas are valid Pydantic models
4. Look for import errors or missing dependencies
5. Fix any issues found.`,
      context: { projectName: args.projectName, iteration: args.iteration },
      instructions: ['Verify backend compiles', 'Check schemas', 'Fix issues'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: {
        passed: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'backend', `iteration-${args.iteration}`]
}));

export const integrationCheckTask = defineTask('integration-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Integration check',
  description: 'Verify end-to-end data flow between frontend and backend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration QA engineer',
      task: `Check end-to-end integration of the FPL Picker app:
1. Verify all frontend API client methods match backend endpoint signatures
2. Check all React Query hooks use correct API methods
3. Verify types match between frontend and backend schemas
4. Check the optimizer page data flow: import squad -> fetch fixtures -> fetch suggestions
5. Ensure no orphaned or mismatched endpoints
Fix any issues found.`,
      context: { projectName: args.projectName, iteration: args.iteration },
      instructions: ['Compare frontend API calls with backend endpoints', 'Check type alignment', 'Fix mismatches'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: {
        passed: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'integration', `iteration-${args.iteration}`]
}));

export const qualityScoringTask = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Score quality (iteration ${args.iteration})`,
  description: 'Comprehensive quality scoring across all checks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior QA lead',
      task: `Score the overall quality of the FPL Picker refactoring:

Frontend check: ${JSON.stringify(args.frontendCheck)}
Backend check: ${JSON.stringify(args.backendCheck)}
Integration check: ${JSON.stringify(args.integrationCheck)}
Target quality: ${args.targetQuality}

Score 0-100 across these dimensions:
- Completeness (30%): Are all requested features implemented?
- Correctness (30%): Does the code compile? Are there type errors?
- Integration (20%): Do frontend and backend work together correctly?
- Code Quality (20%): Clean code, no unused imports, proper error handling?

Provide specific recommendations for improvement if score < target.`,
      context: args,
      instructions: ['Analyze all check results', 'Score each dimension', 'Calculate weighted overall', 'Provide actionable recommendations'],
      outputFormat: 'JSON with overallScore (number 0-100), scores (object), summary (string), recommendations (array), criticalIssues (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore', 'summary'],
      properties: {
        overallScore: { type: 'number' },
        scores: { type: 'object' },
        summary: { type: 'string' },
        recommendations: { type: 'array' },
        criticalIssues: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality-scoring', `iteration-${args.iteration}`]
}));

export const applyFixesTask = defineTask('apply-fixes', (args, taskCtx) => ({
  kind: 'agent',
  title: `Apply quality fixes (iteration ${args.iteration})`,
  description: 'Fix issues identified in quality checks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer',
      task: `Fix the issues found in quality checks for the FPL Picker app:

Quality score: ${JSON.stringify(args.qualityScore)}
Frontend issues: ${JSON.stringify(args.frontendCheck)}
Backend issues: ${JSON.stringify(args.backendCheck)}
Integration issues: ${JSON.stringify(args.integrationCheck)}

Working directory: /Users/eyaldavid/fpl picker

Fix all critical issues and as many recommendations as possible. Focus on:
1. Compilation errors first
2. Type mismatches
3. Missing imports
4. Integration issues
5. Code quality

IMPORTANT: Actually fix the code. Return summary of all changes.`,
      context: args,
      instructions: ['Fix critical issues first', 'Then address recommendations', 'Verify fixes compile'],
      outputFormat: 'JSON with filesModified (array), fixesApplied (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['fixesApplied', 'summary'],
      properties: {
        filesModified: { type: 'array' },
        fixesApplied: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fixes', `iteration-${args.iteration}`]
}));

export const finalReviewTask = defineTask('final-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Final implementation review',
  description: 'Comprehensive final assessment of the refactoring',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer and reviewer',
      task: `Final review of the FPL Picker team management refactoring:

Converged: ${args.converged}
Final quality: ${args.currentQuality}/${args.targetQuality}
Iterations: ${JSON.stringify(args.iterationResults?.length || 0)}

Review:
1. All requested modules removed (transfers, predictions, players pages)
2. Dashboard simplified to team management focus
3. Next-opponent feature working (column + fixtures section)
4. Team suggestions working (subs + transfers)
5. App compiles and runs
6. No broken links or dead code

Provide verdict and any follow-up recommendations.`,
      context: args,
      instructions: ['Assess overall completion', 'Verify all requirements met', 'Provide verdict'],
      outputFormat: 'JSON with verdict (string), approved (boolean), confidence (number), strengths (array), concerns (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['verdict', 'approved'],
      properties: {
        verdict: { type: 'string' },
        approved: { type: 'boolean' },
        confidence: { type: 'number' },
        strengths: { type: 'array' },
        concerns: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['final-review']
}));
