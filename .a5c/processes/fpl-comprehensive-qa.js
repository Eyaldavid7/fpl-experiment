/**
 * @process fpl-comprehensive-qa
 * @description Comprehensive pre-production QA for the FPL Picker app.
 *   Tests ALL backend endpoints, frontend features, integration, deployment,
 *   race conditions, edge cases, and UX quality. Target: 98/100.
 * @inputs { targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

const PROJECT = '/Users/eyaldavid/fpl picker';
const BACKEND_URL = 'https://fpl-picker-backend-567427318686.us-east1.run.app';
const FRONTEND_URL = 'https://fpl-picker-app.web.app';
const API = `${BACKEND_URL}/api`;
const TEST_TEAM_ID = 11599575;

// =====================================================================
// Phase 1 — Backend Unit & API Tests
// =====================================================================

const backendUnitTests = defineTask('backend-unit-tests', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Run backend pytest suite',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Run the full backend test suite for the FPL Picker app and report results.

Steps:
1. cd "${PROJECT}/backend"
2. Run: python -m pytest tests/ -v --tb=short 2>&1
3. Collect: total tests, passed, failed, errors, warnings
4. If any tests FAIL, read the failing test file and the source it tests, diagnose the issue, and FIX IT
5. Re-run tests after fixes until all pass
6. Run linting: python -m ruff check app/ tests/ --output-format=text 2>&1
7. Fix any lint issues found

Return JSON: { totalTests, passed, failed, errors, lintIssues, allPassed: boolean, fixesApplied: [...] }`,
      context: { projectPath: PROJECT },
      instructions: [
        'Actually run pytest and capture output',
        'Fix any failures by editing source files',
        'Run ruff lint and fix issues',
        'Return structured results'
      ],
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
  labels: ['backend', 'unit-tests']
}));

const backendApiTests = defineTask('backend-api-tests', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Test ALL backend API endpoints against deployed service',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'API QA engineer',
      task: `Test every deployed backend API endpoint for the FPL Picker app at ${API}.
Run curl commands and verify responses. Test each endpoint thoroughly.

ENDPOINTS TO TEST:

1. HEALTH:
   - GET ${API}/health → expect 200, JSON with status/version
   - GET ${API}/health/ready → expect 200
   - GET ${API}/health/detailed → expect 200, JSON with fpl_api/cache/solver checks

2. DATA:
   - GET ${API}/data/players?limit=5 → expect 200, array of players with id, web_name, position, form, etc.
   - GET ${API}/data/players/328 → expect 200, single player with history
   - GET ${API}/data/players/999999 → expect 404
   - GET ${API}/data/teams → expect 200, 20 teams
   - GET ${API}/data/fixtures?gameweek=29 → expect 200, fixtures array
   - GET ${API}/data/gameweeks/current → expect 200, current GW info
   - GET ${API}/data/gameweeks → expect 200, all GWs

3. SQUAD IMPORT:
   - POST ${API}/squad-import/team-id with {"team_id": ${TEST_TEAM_ID}} → expect 200, 15 players, starting_xi (11), bench (4), captain_id, bank, team_value
   - POST ${API}/squad-import/team-id with {"team_id": 0} → expect error
   - POST ${API}/squad-import/team-id with {"team_id": 999999999} → expect 404

4. OPTIMIZATION:
   - POST ${API}/optimize/squad with {"budget":1000,"formation":"4-4-2","method":"ilp"} → expect 200, 15 players, formation "4-4-2", captain_id set, check status/chance_of_playing/news fields exist
   - POST ${API}/optimize/squad with {"budget":1000,"formation":"3-4-3","method":"ilp"} → expect 200, verify 3 DEF + 4 MID + 3 FWD in starters
   - POST ${API}/optimize/squad with {"budget":500,"formation":"4-4-2","method":"ilp"} → should work with low budget
   - GET ${API}/optimize/formations → expect list of valid formations

5. SUGGESTIONS:
   - POST ${API}/suggestions/substitutes with {"squad_player_ids":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"formation":"4-4-2"} → expect 200, check squad_fixtures has 15 entries, each has player_id/web_name/position/fdr/next_opponent
   - POST ${API}/suggestions/substitutes with invalid IDs → expect 404
   - POST ${API}/suggestions/substitutes with only 10 IDs → expect 422 validation error
   - POST ${API}/suggestions/transfers with {"squad_player_ids":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"budget_remaining":10,"free_transfers":2} → expect 200

6. FIXTURES:
   - POST ${API}/fixtures/squad-fixtures with {"player_ids":[470,408,442]} → expect 200, fixtures per player

For each test: note status code, verify response shape, check for errors.
If ANY endpoint returns unexpected results, document the exact request and response.

Return JSON: {
  totalEndpoints: number,
  passed: number,
  failed: number,
  results: [{endpoint, method, status, passed, notes}],
  criticalFailures: [...]
}`,
      context: {},
      instructions: [
        'Test EVERY endpoint listed above with actual curl commands',
        'Check response shapes and status codes carefully',
        'Test error cases too',
        'Be thorough — this is pre-production QA'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['totalEndpoints', 'passed', 'failed'],
      properties: {
        totalEndpoints: { type: 'number' },
        passed: { type: 'number' },
        failed: { type: 'number' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'api-tests']
}));

// =====================================================================
// Phase 2 — Frontend Code Quality
// =====================================================================

const frontendTypeCheck = defineTask('frontend-type-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend TypeScript type-check and lint',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Run TypeScript type checking and linting on the FPL Picker frontend.

Steps:
1. cd "${PROJECT}/frontend"
2. Run: npx tsc --noEmit 2>&1
3. Run: npx next lint 2>&1
4. If there are ANY TypeScript errors, read the files, understand the issues, and FIX them
5. Re-run after fixes
6. Verify the build works: NEXT_PUBLIC_API_URL=${API} npm run build 2>&1
7. Check build output size and pages

Return JSON: {
  typeErrors: number,
  lintWarnings: number,
  buildSucceeded: boolean,
  buildPages: [...],
  fixesApplied: [...],
  allClean: boolean
}`,
      context: { projectPath: PROJECT },
      instructions: [
        'Run tsc --noEmit and capture errors',
        'Fix any type errors in source files',
        'Run next lint',
        'Verify build succeeds',
        'Return structured results'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allClean', 'buildSucceeded'],
      properties: { allClean: { type: 'boolean' }, buildSucceeded: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'type-check']
}));

const frontendCodeReview = defineTask('frontend-code-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deep frontend code review — all components and hooks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React reviewer and UX engineer',
      task: `Deep code review of the FPL Picker frontend for production readiness.

Read ALL of these files and audit for bugs, inconsistencies, missing error handling:

1. ${PROJECT}/frontend/src/app/optimizer/page.tsx — Main page (1300+ lines)
   CHECK:
   - Race condition: manuallyLoadedRef guards auto-load onSuccess
   - handleLoadTeam properly resets teamIdImport state
   - handleTeamIdImport saves to localStorage and sets importedPlayerIds
   - useEffect dependencies are correct (no missing deps causing stale closures)
   - Budget auto-fill from teamBank
   - No double-division on bank/team_value display
   - Availability column in Full Squad table (colSpan=7, status/chance_of_playing cells)
   - handleOptimize sends locked_players from importedPlayerIds

2. ${PROJECT}/frontend/src/components/TeamSuggestions.tsx
   CHECK:
   - squad_fixtures rendered in no-suggestions state (Next Fixture Overview)
   - FDRBadge rendering with parseOpponent helper
   - Budget auto-fill from teamBank prop with useEffect
   - "Auto-filled from last GW deadline" note

3. ${PROJECT}/frontend/src/components/PitchView.tsx
   CHECK:
   - Doubtful player warning badge (yellow !)
   - chance_of_playing percentage display
   - title attribute for injury news on hover
   - Correct position color mapping

4. ${PROJECT}/frontend/src/components/SavedTeams.tsx
   CHECK:
   - onLoadTeam passes both playerIds AND teamName
   - Rename, delete, create functionality
   - Date formatting

5. ${PROJECT}/frontend/src/hooks/useApi.ts
   CHECK:
   - All mutations properly typed
   - API base URL resolution
   - Error handling

6. ${PROJECT}/frontend/src/hooks/useFirestore.ts
   CHECK:
   - Firestore CRUD operations
   - Query invalidation on mutations

7. ${PROJECT}/frontend/src/lib/api-client.ts
   CHECK:
   - Base URL config
   - importTeamById endpoint path
   - Error response handling

8. ${PROJECT}/frontend/src/types/index.ts
   CHECK:
   - SquadPlayer has status, chance_of_playing, news fields
   - SubstituteResponse has squad_fixtures field
   - SquadPlayerFixture interface matches backend schema
   - All interfaces match their backend counterparts

For each file, note: bugs found, potential issues, code quality concerns.
If you find ACTUAL bugs (not style preferences), FIX THEM in the files.

Return JSON: {
  filesReviewed: number,
  bugsFound: number,
  bugsFixed: number,
  warnings: [...],
  fixesApplied: [...],
  productionReady: boolean
}`,
      context: {},
      instructions: [
        'Read EVERY file listed completely',
        'Look for actual bugs, not style issues',
        'Fix any bugs found',
        'Be thorough — this is pre-production'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['productionReady', 'bugsFound'],
      properties: { productionReady: { type: 'boolean' }, bugsFound: { type: 'number' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'code-review']
}));

// =====================================================================
// Phase 3 — Backend Code Review
// =====================================================================

const backendCodeReview = defineTask('backend-code-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deep backend code review — all endpoints and logic',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python backend reviewer',
      task: `Deep code review of the FPL Picker backend for production readiness.

Read ALL of these files and audit for bugs, security issues, edge cases:

1. ${PROJECT}/backend/app/api/endpoints/optimize.py
   CHECK:
   - Players with chance_of_playing < 50 are excluded
   - Doubtful players (50-99%) get discounted predictions
   - status/chance_of_playing/news fields populated in SquadPlayer response
   - Budget conversion (0.1m units → real)
   - No division by zero or uncaught exceptions

2. ${PROJECT}/backend/app/api/endpoints/suggestions.py
   CHECK:
   - FDR multipliers: {1:1.15, 2:1.08, 3:1.0, 4:0.92, 5:0.85}
   - _fixture_adjusted_score handles missing fixture (returns base score)
   - squad_fixtures populated for ALL 15 players (starters + bench)
   - squad_fixtures sorted: starters first by points desc, then bench
   - _availability_ok checks both status and chance_of_playing
   - Reason text mentions FDR when diff >= 1
   - No crashes when fixture_lookup is empty

3. ${PROJECT}/backend/app/api/endpoints/squad_import.py
   CHECK:
   - team-id import: fetches entry, current GW, picks, bootstrap
   - Bank adjustment for pending transfers (transfers with event > current_gw)
   - Division: bank and team_value divided by 10 (0.1m → m) only ONCE
   - 404 handling for invalid team IDs
   - position mapping via POSITION_MAP

4. ${PROJECT}/backend/app/api/schemas/suggestions.py
   CHECK:
   - SquadPlayerFixture model has all required fields
   - SubstituteResponse has squad_fixtures: list[SquadPlayerFixture] = []

5. ${PROJECT}/backend/app/api/schemas/optimization.py
   CHECK:
   - SquadPlayer has status, chance_of_playing, news fields

6. ${PROJECT}/backend/app/data/fpl_client.py
   CHECK:
   - All endpoint URLs correct
   - Caching works properly
   - get_entry_transfers method exists
   - get_typed_fixtures method works

7. ${PROJECT}/backend/app/data/models.py
   CHECK:
   - Player model has all fields used by endpoints
   - Position enum values correct

8. ${PROJECT}/backend/app/optimization/ilp_solver.py
   CHECK:
   - Formation constraints correct (2 GK, 5 DEF, 5 MID, 3 FWD for squad)
   - Max 3 per team constraint
   - Captain gets 2x points

For each file, note bugs/issues found. FIX any actual bugs.

Return JSON: {
  filesReviewed: number,
  bugsFound: number,
  bugsFixed: number,
  securityIssues: [...],
  edgeCases: [...],
  fixesApplied: [...],
  productionReady: boolean
}`,
      context: {},
      instructions: [
        'Read EVERY file listed',
        'Focus on correctness bugs and edge cases',
        'Fix bugs found',
        'Check for security issues (injection, etc.)'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['productionReady', 'bugsFound'],
      properties: { productionReady: { type: 'boolean' }, bugsFound: { type: 'number' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'code-review']
}));

// =====================================================================
// Phase 4 — Integration Testing (deployed)
// =====================================================================

const integrationTests = defineTask('integration-tests', (args, taskCtx) => ({
  kind: 'agent',
  title: 'End-to-end integration tests against deployed app',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration QA engineer',
      task: `Run end-to-end integration tests against the deployed FPL Picker app.
Test the FULL user flows as they would work in the browser.

FLOW 1: Team ID Import → Suggestions
1. POST ${API}/squad-import/team-id {"team_id":${TEST_TEAM_ID}}
   - Verify: 15 players, bank > 0, team_value > 0, captain_id set
   - Save the player_ids array
2. POST ${API}/suggestions/substitutes {"squad_player_ids":[extracted IDs],"formation":"4-4-2"}
   - Verify: squad_fixtures has 15 entries
   - Each fixture has: player_id, web_name, position, predicted_points, next_opponent, fdr, is_starter
   - Starters (is_starter=true) count = 11
   - Bench (is_starter=false) count = 4
3. POST ${API}/suggestions/transfers {"squad_player_ids":[extracted IDs],"budget_remaining":10,"free_transfers":2}
   - Verify: response has suggestions array, total_point_gain, transfers_used

FLOW 2: Optimization → Availability
1. POST ${API}/optimize/squad {"budget":1000,"formation":"4-4-2","method":"ilp"}
   - Verify: 15 players returned
   - Check each player has: status, chance_of_playing, news fields
   - Verify no player has status "i", "s", or "u" (should be filtered out)
   - Verify no player has chance_of_playing < 50
   - If any player has chance_of_playing < 100, verify predicted_points is discounted
2. POST ${API}/optimize/squad {"budget":1000,"formation":"3-5-2","method":"ilp"}
   - Verify: formation constraint respected (3 DEF, 5 MID, 2 FWD in starters)

FLOW 3: Multi-formation substitution consistency
1. For each formation ["3-4-3","3-5-2","4-3-3","4-4-2","4-5-1","5-3-2","5-4-1"]:
   POST ${API}/suggestions/substitutes {"squad_player_ids":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"formation":"<formation>"}
   - Verify: response 200, squad_fixtures always has 15 entries
   - Verify: starters count matches formation

FLOW 4: Error handling
1. POST ${API}/squad-import/team-id {"team_id":0} → expect 4xx
2. POST ${API}/suggestions/substitutes {"squad_player_ids":[1,2,3]} → expect 4xx (too few)
3. POST ${API}/optimize/squad {"budget":1000,"formation":"9-9-9"} → expect 4xx
4. GET ${API}/data/players/0 → expect 404

FLOW 5: Data consistency
1. GET ${API}/data/teams → save team count
2. GET ${API}/data/fixtures → verify team IDs in fixtures match team list
3. GET ${API}/data/gameweeks/current → save current GW number
4. POST ${API}/squad-import/team-id {"team_id":${TEST_TEAM_ID}} → verify gameweek matches

Return JSON: {
  totalFlows: number,
  totalChecks: number,
  passed: number,
  failed: number,
  flowResults: [{flow, checks, passed, failed, notes}],
  criticalIssues: [...]
}`,
      context: {},
      instructions: [
        'Run ALL flows with actual curl commands',
        'Use jq to parse responses where helpful',
        'Test every assertion listed',
        'Document any failures with exact request/response'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['totalChecks', 'passed', 'failed'],
      properties: {
        totalChecks: { type: 'number' },
        passed: { type: 'number' },
        failed: { type: 'number' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['integration', 'e2e']
}));

// =====================================================================
// Phase 5 — Deployment Verification
// =====================================================================

const deploymentVerification = defineTask('deployment-verification', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify both frontend and backend deployments',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps QA engineer',
      task: `Verify both the frontend (Firebase Hosting) and backend (Cloud Run) deployments are working correctly.

BACKEND CHECKS:
1. curl -s ${API}/health → expect 200
2. curl -s ${API}/health/detailed → check all subsystems healthy
3. Check response headers for CORS: curl -sI -X OPTIONS ${API}/health -H "Origin: ${FRONTEND_URL}" -H "Access-Control-Request-Method: POST"
4. Check response time: curl -s -o /dev/null -w "%{time_total}" ${API}/health (should be < 2s)

FRONTEND CHECKS:
1. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL} → expect 200
2. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL}/optimizer → expect 200
3. curl -s ${FRONTEND_URL}/optimizer | grep -c "squad_fixtures\\|Team Optimizer\\|fpl" → expect > 0
4. Check that the JS bundle contains key features:
   - curl -s ${FRONTEND_URL}/optimizer | grep -o 'page-[a-z0-9]*.js' | head -1 → get bundle name
   - Fetch the bundle and check it contains: "squad_fixtures", "manuallyLoadedRef", "chance_of_playing", "Next Fixture Overview"
5. Verify clean URLs: curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL}/optimizer (not /optimizer.html)

CROSS-ORIGIN:
1. Verify the frontend can reach the backend (CORS headers present)

Return JSON: {
  backendHealthy: boolean,
  frontendDeployed: boolean,
  corsWorking: boolean,
  responseTimeMs: number,
  bundleContainsFeatures: boolean,
  allChecks: [{check, passed, details}],
  issues: [...]
}`,
      context: {},
      instructions: [
        'Run all checks with curl',
        'Verify CORS headers',
        'Check bundle contains latest features',
        'Report any issues'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['backendHealthy', 'frontendDeployed'],
      properties: {
        backendHealthy: { type: 'boolean' },
        frontendDeployed: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deployment', 'verification']
}));

// =====================================================================
// Quality Scoring & Fix Tasks
// =====================================================================

const qualityScoring = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Quality scoring (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA Lead — strict pre-production scoring',
      task: `Score the overall quality of the FPL Picker app for production readiness.

Iteration: ${args.iteration}
Target: ${args.targetQuality}/100

Results from this iteration:
- Backend Unit Tests: ${JSON.stringify(args.unitTestResult)}
- Backend API Tests: ${JSON.stringify(args.apiTestResult)}
- Frontend Type Check: ${JSON.stringify(args.frontendTypeResult)}
- Frontend Code Review: ${JSON.stringify(args.frontendReviewResult)}
- Backend Code Review: ${JSON.stringify(args.backendReviewResult)}
- Integration Tests: ${JSON.stringify(args.integrationResult)}
- Deployment Verification: ${JSON.stringify(args.deploymentResult)}

SCORING RUBRIC (100 points total):

1. Backend Unit Tests (15 pts)
   - All tests pass: 10 pts
   - No lint issues: 3 pts
   - Good coverage: 2 pts

2. Backend API Endpoints (15 pts)
   - All endpoints return correct status codes: 8 pts
   - Response shapes match schemas: 4 pts
   - Error cases handled: 3 pts

3. Frontend Code Quality (10 pts)
   - Zero TypeScript errors: 5 pts
   - Build succeeds: 3 pts
   - No lint warnings: 2 pts

4. Frontend Code Review (10 pts)
   - No bugs found: 5 pts
   - Race conditions handled: 3 pts
   - Error states handled: 2 pts

5. Backend Code Review (10 pts)
   - No bugs found: 5 pts
   - Edge cases handled: 3 pts
   - No security issues: 2 pts

6. Integration Tests (20 pts)
   - Team import flow works: 5 pts
   - Optimizer + availability works: 5 pts
   - Substitution suggestions + fixtures work: 5 pts
   - Error handling flows work: 5 pts

7. Deployment (10 pts)
   - Backend healthy and responsive: 4 pts
   - Frontend deployed with latest features: 4 pts
   - CORS working: 2 pts

8. Data Correctness (10 pts)
   - FDR values correct (1-5): 2 pts
   - Bank/budget not double-divided: 2 pts
   - Availability filtering correct: 2 pts
   - squad_fixtures populated for all 15 players: 2 pts
   - Predictions discounted for doubtful players: 2 pts

Be STRICT. Deduct points for any issue found. List every deduction.

Return JSON: {
  overallScore: number,
  breakdown: {category, maxPoints, scored, deductions: [...]},
  criticalIssues: [...],
  recommendations: [...],
  summary: string
}`,
      context: { iteration: args.iteration },
      instructions: ['Score strictly', 'Justify every deduction', 'List critical issues'],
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
  labels: ['quality-scoring', `iteration-${args.iteration}`]
}));

const fixIssues = defineTask('fix-issues', (args, taskCtx) => ({
  kind: 'agent',
  title: `Fix issues from iteration ${args.iteration}`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer — bug fixer',
      task: `Fix ALL issues found during quality testing of the FPL Picker app.

Current score: ${args.currentScore}/${args.targetQuality}
Critical issues to fix:
${JSON.stringify(args.criticalIssues, null, 2)}

Recommendations:
${JSON.stringify(args.recommendations, null, 2)}

INSTRUCTIONS:
1. Read each file mentioned in the issues
2. Fix every issue listed — actually edit the files
3. After all fixes, verify:
   - cd "${PROJECT}/backend" && python -m pytest tests/ -v --tb=short
   - cd "${PROJECT}/frontend" && npx tsc --noEmit
   - cd "${PROJECT}/frontend" && NEXT_PUBLIC_API_URL=${API} npm run build
4. If any issues require deployment:
   - Backend: cd "${PROJECT}" && gcloud run deploy fpl-picker-backend --source backend --project finance-categorizer-fbbb1 --region us-east1 --allow-unauthenticated --set-env-vars "FPL_GEMINI_API_KEY=AIzaSyDI1NOS1VwT0xS9S-MiYYqPRuovFhhZXG8" --quiet
   - Frontend: cd "${PROJECT}" && firebase deploy --only hosting

Return JSON: {
  issuesFixed: number,
  issuesRemaining: number,
  fixDetails: [{issue, fix, file, verified}],
  redeployed: {backend: boolean, frontend: boolean},
  allFixed: boolean
}`,
      context: { iteration: args.iteration },
      instructions: [
        'Fix ALL listed issues',
        'Verify fixes with tests/builds',
        'Redeploy if needed',
        'Return detailed results'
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
  labels: ['fix', `iteration-${args.iteration}`]
}));

const finalReview = defineTask('final-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Final production readiness review',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer — final sign-off',
      task: `Final production readiness review for the FPL Picker app.

Quality score: ${args.finalScore}/${args.targetQuality}
Iterations: ${args.iterations}
Converged: ${args.converged}

Last scoring details:
${JSON.stringify(args.lastScoring, null, 2)}

VERIFY (actually run these commands):
1. curl -s ${API}/health/detailed | python3 -m json.tool
2. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL}/optimizer
3. curl -s -X POST ${API}/squad-import/team-id -H 'Content-Type: application/json' -d '{"team_id":${TEST_TEAM_ID}}' | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'Players: {len(d[\"players\"])}, Bank: {d[\"bank\"]}, Captain: {d[\"captain_id\"]}')"
4. curl -s -X POST ${API}/optimize/squad -H 'Content-Type: application/json' -d '{"budget":1000,"formation":"4-4-2","method":"ilp"}' | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'Squad: {len(d[\"squad\"])}, Score: {d[\"total_predicted_points\"]:.1f}, Formation: {d[\"formation\"]}')"

Provide your final verdict:
- Is this app ready for production?
- Any remaining concerns?
- What should be monitored after launch?

Return JSON: {
  verdict: string,
  approved: boolean,
  confidence: number (0-100),
  strengths: [...],
  concerns: [...],
  monitoringRecommendations: [...]
}`,
      context: {},
      instructions: ['Run verification commands', 'Be thorough in assessment', 'Provide honest verdict'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['verdict', 'approved'],
      properties: { verdict: { type: 'string' }, approved: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['final-review']
}));

// =====================================================================
// Process Orchestration
// =====================================================================

export async function process(inputs, ctx) {
  const {
    targetQuality = 98,
    maxIterations = 5
  } = inputs;

  // ── Phase 1: Parallel backend tests ──────────────────────────────
  const [unitTestResult, apiTestResult] = await ctx.parallel.all([
    () => ctx.task(backendUnitTests, {}),
    () => ctx.task(backendApiTests, {}),
  ]);

  // ── Phase 2: Parallel frontend checks ────────────────────────────
  const [frontendTypeResult, frontendReviewResult] = await ctx.parallel.all([
    () => ctx.task(frontendTypeCheck, {}),
    () => ctx.task(frontendCodeReview, {}),
  ]);

  // ── Phase 3: Backend code review (after unit tests to inform) ────
  const backendReviewResult = await ctx.task(backendCodeReview, {});

  // ── Phase 4: Integration tests + deployment verification ─────────
  const [integrationResult, deploymentResult] = await ctx.parallel.all([
    () => ctx.task(integrationTests, {}),
    () => ctx.task(deploymentVerification, {}),
  ]);

  // ── Phase 5: Quality convergence loop ────────────────────────────
  let iteration = 0;
  let converged = false;
  let lastScoring = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    // Score
    const scoring = await ctx.task(qualityScoring, {
      iteration,
      targetQuality,
      unitTestResult,
      apiTestResult,
      frontendTypeResult,
      frontendReviewResult,
      backendReviewResult,
      integrationResult,
      deploymentResult,
    });

    lastScoring = scoring;
    const score = scoring?.overallScore ?? 0;

    if (score >= targetQuality) {
      converged = true;
    } else {
      // Fix issues and re-test
      const fixes = await ctx.task(fixIssues, {
        iteration,
        currentScore: score,
        targetQuality,
        criticalIssues: scoring?.criticalIssues || [],
        recommendations: scoring?.recommendations || [],
      });

      // Re-run the checks that are most likely affected by fixes
      const [reIntegration, reDeployment] = await ctx.parallel.all([
        () => ctx.task(integrationTests, { iteration }),
        () => ctx.task(deploymentVerification, { iteration }),
      ]);

      // Update results for next scoring iteration
      Object.assign(integrationResult || {}, reIntegration || {});
      Object.assign(deploymentResult || {}, reDeployment || {});
    }
  }

  // ── Phase 6: Final review ────────────────────────────────────────
  const review = await ctx.task(finalReview, {
    finalScore: lastScoring?.overallScore ?? 0,
    targetQuality,
    iterations: iteration,
    converged,
    lastScoring,
  });

  // ── Final approval gate ──────────────────────────────────────────
  await ctx.breakpoint({
    question: `Quality: ${lastScoring?.overallScore}/${targetQuality}. Verdict: ${review?.verdict}. Approve for production?`,
    title: 'Production Approval Gate',
    context: { review, scoring: lastScoring }
  });

  return {
    success: converged,
    quality: lastScoring?.overallScore,
    iterations: iteration,
    review
  };
}
