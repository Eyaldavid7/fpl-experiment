/**
 * @process fpl-production-fix
 * @description Audit, fix, test, deploy, and verify the FPL Picker production environment.
 *   Systematically identifies all issues, fixes them, runs comprehensive tests,
 *   deploys to production, and verifies everything works end-to-end.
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
// Phase 1 — Production State Audit
// =====================================================================

const auditProductionState = defineTask('audit-production-state', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Comprehensive production state audit',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Production SRE engineer',
      task: `Perform a comprehensive audit of the FPL Picker production environment.

BACKEND AUDIT (${API}):
1. GET ${API}/health → check status
2. GET ${API}/health/detailed → check all subsystems
3. GET ${API}/data/players?limit=3 → check data freshness (form, total_points)
4. GET ${API}/data/gameweeks → check current gameweek detection
5. POST ${API}/optimize/squad {"budget":1000,"formation":"4-4-2","method":"ilp"} → check full optimization
6. POST ${API}/squad-import/team-id {"team_id":${TEST_TEAM_ID}} → check team import (15 players, bank, team_value, captain)
7. POST ${API}/suggestions/substitutes {"squad_player_ids":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"formation":"4-4-2"} → check fixture awareness
8. POST ${API}/suggestions/transfers {"squad_player_ids":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"budget_remaining":50,"free_transfers":2} → check transfer suggestions
9. POST ${API}/chips/strategy {"current_squad":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"available_chips":["wildcard","bench_boost","triple_captain","free_hit"],"current_gw":29} → check chip strategy
10. POST ${API}/fixtures/squad-fixtures {"player_ids":[430,328,351],"num_gameweeks":5} → check fixture analysis
11. Check CORS headers: curl -sI -X OPTIONS ${API}/health -H "Origin: ${FRONTEND_URL}" -H "Access-Control-Request-Method: POST"

FRONTEND AUDIT:
1. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL} → check homepage
2. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL}/optimizer → check optimizer page
3. Check that optimizer page contains key React components (search for class names in HTML)
4. Get the JS chunk names and verify they exist

LOCAL CODE AUDIT:
1. cd "${PROJECT}" && git status → check uncommitted files
2. cd "${PROJECT}" && git diff --stat HEAD → check change magnitude
3. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short 2>&1 → run all tests
4. cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1 → type check
5. cd "${PROJECT}/frontend" && npm run build 2>&1 → verify build

DEPLOYMENT CONFIG AUDIT:
1. Check firebase.json configuration
2. Check .firebaserc project ID
3. Check frontend/.env.production API URL
4. Check backend/Dockerfile configuration
5. Check firestore.rules security

For EVERY check: record pass/fail, response, and any issues found.

Return JSON: {
  backendStatus: { healthy: boolean, endpointsWorking: number, endpointsFailing: number, issues: [...] },
  frontendStatus: { deployed: boolean, pagesWorking: number, issues: [...] },
  localCodeStatus: { testsPass: boolean, typeCheckPass: boolean, buildPass: boolean, uncommittedFiles: number, issues: [...] },
  deploymentConfig: { correct: boolean, issues: [...] },
  criticalIssues: [...],
  allIssues: [...],
  overallHealthy: boolean
}`,
      context: {},
      instructions: [
        'Run ALL checks listed with actual commands',
        'Be thorough — test every endpoint',
        'Document exact errors for any failures',
        'Check data correctness not just HTTP status codes'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['overallHealthy', 'criticalIssues'],
      properties: {
        overallHealthy: { type: 'boolean' },
        criticalIssues: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['audit', 'production']
}));

// =====================================================================
// Phase 2 — Fix All Issues Found
// =====================================================================

const fixAllIssues = defineTask('fix-all-issues', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix all production issues identified in audit',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer — production bug fixer',
      task: `Fix ALL issues identified during the production audit of the FPL Picker app.

AUDIT RESULTS:
${JSON.stringify(args.auditResult, null, 2)}

KNOWN ISSUES TO CHECK AND FIX:
1. Backend deprecated google.generativeai import — migrate to google.genai if feasible, or suppress warning
2. Any test failures — read the test, read the source, fix the bug
3. Any TypeScript errors — fix type mismatches
4. Any frontend build errors — fix them
5. Firestore rules security (allow all reads/writes) — tighten to authenticated users if Firebase Auth is set up, or add basic rate limiting note
6. Any API endpoint returning wrong data or schema mismatches
7. Any CORS configuration issues
8. Remove any dead code, unused imports

FOR EACH FIX:
1. Read the relevant file(s)
2. Understand the bug
3. Apply the minimal fix
4. Verify the fix works (run test, type check, or curl)

AFTER ALL FIXES:
1. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short
2. cd "${PROJECT}/frontend" && npx tsc --noEmit
3. cd "${PROJECT}/frontend" && npm run build

Return JSON: {
  issuesFixed: number,
  issuesSkipped: number,
  fixDetails: [{ issue: string, file: string, fix: string, verified: boolean }],
  testsPass: boolean,
  typeCheckPass: boolean,
  buildPass: boolean,
  allFixed: boolean
}`,
      context: {},
      instructions: [
        'Fix every issue from the audit',
        'Actually edit files — do not just describe fixes',
        'Verify each fix works',
        'Run full test suite after all fixes'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allFixed', 'testsPass'],
      properties: {
        allFixed: { type: 'boolean' },
        testsPass: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'production']
}));

// =====================================================================
// Phase 3 — Comprehensive Testing After Fixes
// =====================================================================

const backendTests = defineTask('backend-tests-post-fix', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Run full backend test suite after fixes',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Run the complete backend test suite for FPL Picker and ensure everything passes.

Steps:
1. cd "${PROJECT}/backend"
2. Run: python3 -m pytest tests/ -v --tb=short 2>&1
3. Count: total, passed, failed, errors
4. If ANY test fails: read the failing test and source, diagnose root cause, FIX the issue
5. Re-run until 100% pass
6. Run: python3 -m pytest tests/ -v --tb=short --co -q 2>&1 (list all test names)

Return JSON: {
  totalTests: number,
  passed: number,
  failed: number,
  errors: number,
  allPassed: boolean,
  fixesApplied: [{ test: string, issue: string, fix: string }]
}`,
      context: {},
      instructions: [
        'Run the full pytest suite',
        'Fix any failures',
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
  labels: ['backend', 'tests', 'post-fix']
}));

const frontendTests = defineTask('frontend-tests-post-fix', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend type check and build after fixes',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Verify the FPL Picker frontend builds correctly after fixes.

Steps:
1. cd "${PROJECT}/frontend"
2. Run: npx tsc --noEmit 2>&1 → capture type errors
3. If type errors exist, FIX them
4. Run: npm run build 2>&1 → verify production build
5. Check build output: ls -la out/ and verify index.html, optimizer.html exist
6. Verify the optimizer page chunk exists and is reasonable size (> 50KB)

Return JSON: {
  typeErrors: number,
  buildSucceeded: boolean,
  buildPages: [string],
  totalBuildSize: string,
  fixesApplied: [{ file: string, issue: string, fix: string }],
  allClean: boolean
}`,
      context: {},
      instructions: [
        'Run tsc --noEmit',
        'Fix any errors',
        'Verify build succeeds',
        'Check output files'
      ],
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
  labels: ['frontend', 'tests', 'post-fix']
}));

// =====================================================================
// Phase 4 — Deploy to Production
// =====================================================================

const deployBackend = defineTask('deploy-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deploy backend to Google Cloud Run',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps deployment engineer',
      task: `Deploy the FPL Picker backend to Google Cloud Run.

Pre-deployment checks:
1. Verify all backend tests pass: cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short
2. Check Dockerfile is valid: cat "${PROJECT}/backend/Dockerfile"
3. Check gcloud auth: gcloud auth list 2>&1

Deploy command:
cd "${PROJECT}" && gcloud run deploy fpl-picker-backend \
  --source backend \
  --project finance-categorizer-fbbb1 \
  --region us-east1 \
  --allow-unauthenticated \
  --set-env-vars "FPL_GEMINI_API_KEY=$(cat backend/.env | grep FPL_GEMINI_API_KEY | cut -d= -f2)" \
  --quiet 2>&1

Post-deployment verification:
1. Wait 30 seconds for rollout
2. curl -s ${API}/health → expect 200
3. curl -s ${API}/health/detailed → expect all checks OK
4. POST ${API}/optimize/squad {"budget":1000,"formation":"4-4-2","method":"ilp"} → expect 200 with 15 players

If deployment fails, capture the error and try to diagnose.

Return JSON: {
  deployed: boolean,
  deployOutput: string,
  healthCheck: boolean,
  detailedHealthCheck: boolean,
  optimizeCheck: boolean,
  deployUrl: string,
  error: string | null
}`,
      context: {},
      instructions: [
        'Run pre-deployment checks',
        'Deploy to Cloud Run',
        'Verify post-deployment health',
        'Return structured results'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['deployed', 'healthCheck'],
      properties: {
        deployed: { type: 'boolean' },
        healthCheck: { type: 'boolean' }
      }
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
  title: 'Deploy frontend to Firebase Hosting',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps deployment engineer',
      task: `Deploy the FPL Picker frontend to Firebase Hosting.

Pre-deployment:
1. cd "${PROJECT}/frontend"
2. Verify .env.production has correct API URL:
   cat .env.production → should be NEXT_PUBLIC_API_URL=${API}
3. Build the frontend: npm run build 2>&1
4. Verify output files: ls -la out/

Deploy:
cd "${PROJECT}" && firebase deploy --only hosting 2>&1

Post-deployment verification:
1. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL} → expect 200
2. curl -s -o /dev/null -w "%{http_code}" ${FRONTEND_URL}/optimizer → expect 200
3. curl -s ${FRONTEND_URL}/optimizer | grep -c "optimizer" → should be > 0
4. Verify JS chunks are served: curl -s ${FRONTEND_URL} | grep -o '/_next/static/chunks/[^"]*' | head -5

Return JSON: {
  deployed: boolean,
  buildOutput: string,
  deployOutput: string,
  homepageStatus: number,
  optimizerStatus: number,
  jsChunksServed: boolean,
  error: string | null
}`,
      context: {},
      instructions: [
        'Build frontend first',
        'Deploy to Firebase',
        'Verify deployment',
        'Return structured results'
      ],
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

// =====================================================================
// Phase 5 — Post-Deployment E2E Verification
// =====================================================================

const postDeployVerification = defineTask('post-deploy-verification', (args, taskCtx) => ({
  kind: 'agent',
  title: 'End-to-end post-deployment verification',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer — post-deployment verification',
      task: `Run comprehensive end-to-end verification of the deployed FPL Picker app.

Test ALL user flows against the live production environment.

FLOW 1: Full Team Import + Management
1. POST ${API}/squad-import/team-id {"team_id":${TEST_TEAM_ID}}
   Verify: 200, 15 players, bank > 0, team_value > 0, captain_id set
   Save player IDs for next tests

FLOW 2: Suggestions with Imported Team
2. POST ${API}/suggestions/substitutes {"squad_player_ids":[extracted IDs],"formation":"4-4-2"}
   Verify: 200, squad_fixtures has 15 entries, each has fdr & next_opponent

3. POST ${API}/suggestions/transfers {"squad_player_ids":[extracted IDs],"budget_remaining":50,"free_transfers":2}
   Verify: 200, suggestions array, total_point_gain

FLOW 3: Optimization
4. POST ${API}/optimize/squad {"budget":1000,"formation":"4-4-2","method":"ilp"}
   Verify: 200, 15 players, captain selected, formation correct
   Verify: each player has status, chance_of_playing, news fields

5. POST ${API}/optimize/squad {"budget":1000,"formation":"3-5-2","method":"ilp"}
   Verify: 200, correct formation (3 DEF, 5 MID, 2 FWD starters)

FLOW 4: Fixture Analysis
6. POST ${API}/fixtures/squad-fixtures {"player_ids":[430,328,351,6,403],"num_gameweeks":5}
   Verify: 200, fixtures per player for 5 GWs

FLOW 5: Chips Strategy
7. POST ${API}/chips/strategy {"current_squad":[470,408,442,348,347,381,329,384,335,283,681,600,414,430,190],"available_chips":["wildcard","bench_boost"],"current_gw":29}
   Verify: 200, recommendations array

FLOW 6: Error Handling
8. POST ${API}/squad-import/team-id {"team_id":0} → expect 4xx
9. POST ${API}/suggestions/substitutes {"squad_player_ids":[1,2]} → expect 422
10. POST ${API}/optimize/squad {} → expect 422

FLOW 7: Frontend Serving
11. curl ${FRONTEND_URL} → 200, contains HTML
12. curl ${FRONTEND_URL}/optimizer → 200, contains optimizer page content
13. curl ${FRONTEND_URL}/nonexistent → still serves SPA (200 or 404 page)

Return JSON: {
  totalChecks: number,
  passed: number,
  failed: number,
  flowResults: [{ flow: string, checks: number, passed: number, failed: number, notes: string }],
  criticalFailures: [...],
  allPassed: boolean
}`,
      context: {},
      instructions: [
        'Run ALL checks with actual curl commands',
        'Parse and verify response data thoroughly',
        'Test error cases',
        'Document any failures with exact request/response'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allPassed', 'totalChecks', 'passed', 'failed'],
      properties: {
        allPassed: { type: 'boolean' },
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
  labels: ['e2e', 'post-deploy']
}));

// =====================================================================
// Quality Scoring
// =====================================================================

const qualityScoring = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Quality scoring (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA Lead — strict production scoring',
      task: `Score the FPL Picker production quality after audit/fix/deploy cycle.

Iteration: ${args.iteration}
Target: ${args.targetQuality}/100

Results:
- Audit: ${JSON.stringify(args.auditResult)}
- Fixes: ${JSON.stringify(args.fixResult)}
- Backend Tests: ${JSON.stringify(args.backendTestResult)}
- Frontend Tests: ${JSON.stringify(args.frontendTestResult)}
- Backend Deploy: ${JSON.stringify(args.backendDeployResult)}
- Frontend Deploy: ${JSON.stringify(args.frontendDeployResult)}
- E2E Verification: ${JSON.stringify(args.e2eResult)}

SCORING (100 pts):
1. Backend Tests (15 pts): All 214+ tests pass
2. Frontend Build (10 pts): Type check + build succeed
3. Backend API (20 pts): All endpoints return correct data
4. Suggestions/Fixtures (15 pts): Subs, transfers, fixtures all work with fixture awareness
5. Deployment (15 pts): Both backend + frontend deployed and healthy
6. E2E Flows (15 pts): All user flows work end-to-end
7. Error Handling (5 pts): Invalid inputs return proper errors
8. Security/Config (5 pts): CORS, Firestore rules, no exposed secrets

Be strict. Deduct for any issue.

Return JSON: {
  overallScore: number,
  breakdown: [{ category: string, maxPoints: number, scored: number, deductions: [string] }],
  criticalIssues: [string],
  recommendations: [string],
  summary: string
}`,
      context: {},
      instructions: ['Score strictly', 'Justify deductions', 'List critical issues'],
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
// Fix Remaining Issues (convergence iteration)
// =====================================================================

const fixRemainingIssues = defineTask('fix-remaining-issues', (args, taskCtx) => ({
  kind: 'agent',
  title: `Fix remaining issues (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior developer — fix remaining production issues',
      task: `Fix ALL remaining issues from the quality scoring of FPL Picker.

Current score: ${args.currentScore}/${args.targetQuality}
Critical issues: ${JSON.stringify(args.criticalIssues, null, 2)}
Recommendations: ${JSON.stringify(args.recommendations, null, 2)}

FIX EVERY ISSUE:
1. Read the relevant files
2. Apply fixes
3. After fixes:
   - cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short
   - cd "${PROJECT}/frontend" && npx tsc --noEmit
   - cd "${PROJECT}/frontend" && npm run build

If fixes require redeployment:
- Backend: cd "${PROJECT}" && gcloud run deploy fpl-picker-backend --source backend --project finance-categorizer-fbbb1 --region us-east1 --allow-unauthenticated --set-env-vars "FPL_GEMINI_API_KEY=$(cat backend/.env | grep FPL_GEMINI_API_KEY | cut -d= -f2)" --quiet
- Frontend: cd "${PROJECT}/frontend" && npm run build && cd "${PROJECT}" && firebase deploy --only hosting

Return JSON: {
  issuesFixed: number,
  issuesRemaining: number,
  fixDetails: [{ issue: string, file: string, fix: string, verified: boolean }],
  redeployed: { backend: boolean, frontend: boolean },
  allFixed: boolean
}`,
      context: {},
      instructions: [
        'Fix ALL issues listed',
        'Verify with tests/builds',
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

  // ── Phase 1: Production State Audit ──────────────────────────────
  const auditResult = await ctx.task(auditProductionState, {});

  // ── Breakpoint: Review audit findings ────────────────────────────
  await ctx.breakpoint({
    question: `Production audit complete. Issues found: ${auditResult?.criticalIssues?.length || 0} critical, ${auditResult?.allIssues?.length || 0} total. Proceed with fixes?`,
    title: 'Audit Review',
    context: { auditResult }
  });

  // ── Phase 2: Fix All Issues ──────────────────────────────────────
  const fixResult = await ctx.task(fixAllIssues, { auditResult });

  // ── Phase 3: Comprehensive Testing (parallel) ────────────────────
  const [backendTestResult, frontendTestResult] = await ctx.parallel.all([
    () => ctx.task(backendTests, {}),
    () => ctx.task(frontendTests, {}),
  ]);

  // ── Phase 4: Deploy to Production (sequential — backend first) ──
  const backendDeployResult = await ctx.task(deployBackend, {});
  const frontendDeployResult = await ctx.task(deployFrontend, {});

  // ── Phase 5: Post-Deployment E2E Verification ────────────────────
  const e2eResult = await ctx.task(postDeployVerification, {});

  // ── Phase 6: Quality Convergence Loop ────────────────────────────
  let iteration = 0;
  let converged = false;
  let lastScoring = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    const scoring = await ctx.task(qualityScoring, {
      iteration,
      targetQuality,
      auditResult,
      fixResult,
      backendTestResult,
      frontendTestResult,
      backendDeployResult,
      frontendDeployResult,
      e2eResult,
    });

    lastScoring = scoring;
    const score = scoring?.overallScore ?? 0;

    if (score >= targetQuality) {
      converged = true;
    } else if (iteration < maxIterations) {
      // Fix remaining issues
      await ctx.task(fixRemainingIssues, {
        iteration,
        currentScore: score,
        targetQuality,
        criticalIssues: scoring?.criticalIssues || [],
        recommendations: scoring?.recommendations || [],
      });

      // Re-verify after fixes
      const reE2e = await ctx.task(postDeployVerification, { iteration });
      Object.assign(e2eResult || {}, reE2e || {});
    }
  }

  // ── Final Approval ───────────────────────────────────────────────
  await ctx.breakpoint({
    question: `Production fix complete. Quality: ${lastScoring?.overallScore}/${targetQuality}. Converged: ${converged}. Approve?`,
    title: 'Production Fix Complete',
    context: { scoring: lastScoring, converged }
  });

  return {
    success: converged,
    quality: lastScoring?.overallScore,
    iterations: iteration,
    scoring: lastScoring
  };
}
