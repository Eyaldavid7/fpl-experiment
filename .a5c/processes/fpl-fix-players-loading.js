/**
 * @process fpl-fix-players-loading
 * @description Fix "Could not load players" error on main screen, ensure full local dev flow works, and deep broad test all features to quality >= 90
 * @inputs { projectName: string, targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

export async function process(inputs, ctx) {
  const {
    projectName = 'fpl-picker',
    targetQuality = 90,
    maxIterations = 3
  } = inputs;

  // ==========================================================================
  // PHASE 1: DEEP INVESTIGATION - Root cause analysis
  // ==========================================================================

  const investigation = await ctx.task(investigateTask, {
    projectName
  });

  // ==========================================================================
  // PHASE 2: FIX ALL ISSUES FOUND
  // ==========================================================================

  const fixes = await ctx.task(fixAllIssuesTask, {
    projectName,
    investigation
  });

  // ==========================================================================
  // PHASE 3: VERIFY FIXES - Quick smoke test
  // ==========================================================================

  const verification = await ctx.task(verifyFixesTask, {
    projectName,
    fixes
  });

  await ctx.breakpoint({
    question: `Fixes applied and verified: ${JSON.stringify(verification)}. Continue to deep broad testing?`,
    title: 'Fixes Verification',
    context: { runId: ctx.runId }
  });

  // ==========================================================================
  // PHASE 4: QUALITY CONVERGENCE - Deep broad testing
  // ==========================================================================

  let iteration = 0;
  let converged = false;
  let lastQualityResult = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    // Run ALL quality checks in parallel - broad and deep
    const [
      typeCheck,
      buildCheck,
      backendCheck,
      apiConnectivity,
      firestoreCheck,
      uiPagesCheck,
      mainPageCheck
    ] = await ctx.parallel.all([
      () => ctx.task(typeCheckTask, { iteration, projectName }),
      () => ctx.task(buildCheckTask, { iteration, projectName }),
      () => ctx.task(backendEndpointsCheckTask, { iteration, projectName }),
      () => ctx.task(apiConnectivityCheckTask, { iteration, projectName }),
      () => ctx.task(firestoreIntegrationCheckTask, { iteration, projectName }),
      () => ctx.task(uiPagesCheckTask, { iteration, projectName }),
      () => ctx.task(mainPagePlayersCheckTask, { iteration, projectName })
    ]);

    // Quality scoring
    const qualityScore = await ctx.task(qualityScoringTask, {
      iteration,
      projectName,
      targetQuality,
      typeCheck,
      buildCheck,
      backendCheck,
      apiConnectivity,
      firestoreCheck,
      uiPagesCheck,
      mainPageCheck
    });

    lastQualityResult = qualityScore;

    if (qualityScore.overallScore >= targetQuality) {
      converged = true;
    } else {
      // Fix issues found in this iteration
      const iterFixes = await ctx.task(fixIterationIssuesTask, {
        iteration,
        projectName,
        qualityScore
      });
    }
  }

  // ==========================================================================
  // PHASE 5: FINAL REVIEW
  // ==========================================================================

  const finalReview = await ctx.task(finalReviewTask, {
    projectName,
    converged,
    currentQuality: lastQualityResult?.overallScore || 0,
    targetQuality,
    iterations: iteration,
    lastQualityResult
  });

  await ctx.breakpoint({
    question: `Deep broad testing complete. Quality: ${lastQualityResult?.overallScore}/${targetQuality}. ${finalReview.verdict}. Approve?`,
    title: 'Final Deep Test Review',
    context: {}
  });

  return {
    success: converged,
    iterations: iteration,
    finalQuality: lastQualityResult?.overallScore || 0,
    verdict: finalReview.verdict
  };
}

// ==========================================================================
// TASK DEFINITIONS
// ==========================================================================

export const investigateTask = defineTask('investigate-players-error', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Investigate "Could not load players" root cause',
  description: 'Deep investigation of why the main screen cannot load players',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack debugger',
      task: `Investigate why the FPL Picker main screen shows "Could not load players. Make sure the backend is running."

The app is at /Users/eyaldavid/fpl picker with:
- Next.js frontend in /frontend (dev server should be on port 3000)
- Python FastAPI backend in /backend (running on port 8000)
- Firebase Hosting at https://fpl-picker-app.web.app
- Backend IS running and healthy at localhost:8000

DO THE FOLLOWING:
1. Read frontend/.env.production and frontend/.env.local - check what API URL is configured
2. Read frontend/src/lib/api-client.ts - check how baseURL is constructed
3. Read frontend/next.config.ts - check if there are any rewrites/proxies
4. Run: curl -s 'http://localhost:8000/api/health' to verify backend
5. Run: curl -s 'http://localhost:8000/api/data/players?limit=1' to verify players endpoint
6. Check if the issue is that the user is viewing the Firebase-deployed version (which can't reach localhost)
7. Check the frontend hooks (src/hooks/useApi.ts) to see how players are fetched
8. Check if there's a React Query provider wrapping the app (layout.tsx or providers)

Determine the EXACT root cause and list ALL issues that need fixing.

Return JSON with: rootCause (string), allIssues (array of {issue, file, fix}), isFirebaseDeploymentIssue (boolean), isLocalDevIssue (boolean)`,
      context: { projectName: args.projectName },
      instructions: [
        'Actually read the files and run the commands',
        'Be thorough - check every layer from env vars to hooks to components',
        'Return structured JSON'
      ],
      outputFormat: 'JSON with rootCause, allIssues, isFirebaseDeploymentIssue, isLocalDevIssue'
    },
    outputSchema: {
      type: 'object',
      required: ['rootCause', 'allIssues'],
      properties: {
        rootCause: { type: 'string' },
        allIssues: { type: 'array' },
        isFirebaseDeploymentIssue: { type: 'boolean' },
        isLocalDevIssue: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['investigation']
}));

export const fixAllIssuesTask = defineTask('fix-all-issues', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix all connectivity and loading issues',
  description: 'Apply all fixes identified in investigation',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack engineer',
      task: `Fix ALL issues found in the FPL Picker app investigation.

Investigation results: ${JSON.stringify(args.investigation)}

The app is at /Users/eyaldavid/fpl picker.

CRITICAL FIXES TO APPLY:
1. Fix frontend/.env.production - if it points to localhost, this is wrong for Firebase deployment. The frontend needs to know where the backend is.
2. Fix frontend/.env.local - ensure correct URL for local development
3. Fix frontend/src/lib/api-client.ts - ensure proper fallback and error handling
4. Fix frontend/next.config.ts - consider adding rewrites back for dev mode (they work in dev, just not in static export)
5. Fix any React Query configuration issues
6. Fix the main page error handling to be more informative
7. Ensure CORS is properly configured in backend/app/config.py

IMPORTANT CONSIDERATIONS:
- The backend is NOT deployed to Railway yet, so Firebase deployment can't reach it
- For local dev: frontend dev server (port 3000) should connect to backend (port 8000)
- For Firebase deployment: the frontend needs a deployed backend URL OR graceful degradation
- Since backend isn't deployed, update .env.production to show a meaningful error or use the same localhost fallback
- Consider adding a better user-facing error message that explains the backend needs to be running

Actually make the code changes using Edit/Write tools. Return a summary of all changes made.`,
      context: { projectName: args.projectName, investigation: args.investigation },
      instructions: [
        'Actually edit the files - do not just describe changes',
        'Test that the changes compile (run tsc --noEmit)',
        'Return JSON summary of all files changed'
      ],
      outputFormat: 'JSON with filesChanged (array), summary (string), localDevFixed (boolean), firebaseFixed (boolean)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesChanged', 'summary'],
      properties: {
        filesChanged: { type: 'array' },
        summary: { type: 'string' },
        localDevFixed: { type: 'boolean' },
        firebaseFixed: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix']
}));

export const verifyFixesTask = defineTask('verify-fixes', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify all fixes work',
  description: 'Quick smoke test of fixes',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify the FPL Picker fixes were applied correctly.

Fixes applied: ${JSON.stringify(args.fixes)}

The app is at /Users/eyaldavid/fpl picker.

Run these verification steps:
1. cd frontend && npx tsc --noEmit (TypeScript check)
2. cd frontend && npm run build (build check)
3. curl -s 'http://localhost:8000/api/health' (backend health)
4. curl -s 'http://localhost:8000/api/data/players?limit=1' (players endpoint)
5. Read the changed files to verify they look correct

Return JSON with: verified (boolean), checks (object with each check result), issues (array of any remaining problems)`,
      context: { projectName: args.projectName, fixes: args.fixes },
      instructions: ['Run all commands', 'Report results accurately'],
      outputFormat: 'JSON with verified, checks, issues'
    },
    outputSchema: {
      type: 'object',
      required: ['verified'],
      properties: {
        verified: { type: 'boolean' },
        checks: { type: 'object' },
        issues: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification']
}));

export const typeCheckTask = defineTask('type-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'TypeScript type check',
  description: 'Run tsc --noEmit and verify zero errors',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'TypeScript engineer',
      task: `Run TypeScript type checking on the FPL Picker frontend.
cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit
Report: passed (boolean), errorCount (number), errors (array of error messages if any)`,
      context: { iteration: args.iteration },
      instructions: ['Run the command', 'Parse output', 'Return JSON'],
      outputFormat: 'JSON with passed, errorCount, errors'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, errorCount: { type: 'number' }, errors: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'typecheck', `iteration-${args.iteration}`]
}));

export const buildCheckTask = defineTask('build-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Next.js build check',
  description: 'Verify frontend builds successfully as static export',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Build engineer',
      task: `Build the FPL Picker frontend and verify static export works.
cd "/Users/eyaldavid/fpl picker/frontend" && npm run build
Check: Build succeeds, output directory exists at frontend/out/, pages are generated.
Return JSON with: passed (boolean), pages (number), outputDir (string), errors (array)`,
      context: { iteration: args.iteration },
      instructions: ['Run build', 'Check output', 'Return JSON'],
      outputFormat: 'JSON with passed, pages, outputDir, errors'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, pages: { type: 'number' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'build', `iteration-${args.iteration}`]
}));

export const backendEndpointsCheckTask = defineTask('backend-endpoints-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Backend endpoints deep check',
  description: 'Test ALL backend API endpoints for correctness',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'API tester',
      task: `Deep test ALL backend API endpoints of the FPL Picker app at http://localhost:8000/api.

Test each endpoint:
1. GET /api/health - should return healthy status
2. GET /api/health/ready - should return ready status
3. GET /api/health/detailed - should return detailed health
4. GET /api/data/players - should return player list with pagination
5. GET /api/data/players?limit=5 - should respect limit param
6. GET /api/data/teams - should return team list
7. GET /api/data/gameweeks - should return gameweek data
8. GET /api/data/fixtures - should return fixture data
9. POST /api/optimize/squad with body {"budget": 100, "formation": "4-4-2"} - test optimization
10. Check CORS headers: curl -H "Origin: http://localhost:3000" -I each endpoint

Use curl with single quotes around URLs. Report each endpoint status.
Return JSON with: passed (boolean), endpoints (array of {path, method, status, working, responseSnippet}), corsWorking (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Test every endpoint', 'Check CORS', 'Be thorough'],
      outputFormat: 'JSON with passed, endpoints array, corsWorking'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, endpoints: { type: 'array' }, corsWorking: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'backend', `iteration-${args.iteration}`]
}));

export const apiConnectivityCheckTask = defineTask('api-connectivity-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend-to-backend connectivity check',
  description: 'Verify the frontend can actually reach the backend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration tester',
      task: `Verify the frontend-to-backend connectivity chain in the FPL Picker app at /Users/eyaldavid/fpl picker.

Check the FULL chain:
1. Read frontend/.env.local - what API URL is configured?
2. Read frontend/.env.production - what API URL is configured?
3. Read frontend/src/lib/api-client.ts - how is baseURL resolved?
4. Read frontend/src/hooks/useApi.ts - how are API calls made?
5. Read frontend/src/app/page.tsx - how does the main page use the players hook?
6. Verify: does the configured URL actually reach a running backend?
7. Check: is there a QueryClient provider in layout.tsx or providers?
8. Check: are there any middleware or interceptors that could block requests?

Focus on: would a user running 'npm run dev' in the frontend directory see players load on the main page?

Return JSON with: passed (boolean), chain (array of {step, status, details}), willPlayersLoad (boolean), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Trace the full request chain', 'Read actual files', 'Return JSON'],
      outputFormat: 'JSON with passed, chain, willPlayersLoad, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, chain: { type: 'array' }, willPlayersLoad: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'connectivity', `iteration-${args.iteration}`]
}));

export const firestoreIntegrationCheckTask = defineTask('firestore-integration-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Firestore integration check',
  description: 'Verify Firestore CRUD integration is complete and correct',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Firebase specialist',
      task: `Verify the Firestore integration in the FPL Picker app at /Users/eyaldavid/fpl picker.

Check:
1. Read frontend/src/lib/firebase.ts - Firebase initialization
2. Read frontend/src/lib/firestore.ts - CRUD functions
3. Read frontend/src/hooks/useFirestore.ts - React Query hooks
4. Read frontend/src/components/SavedTeams.tsx - UI component
5. Check the optimizer page uses save/load functionality
6. Verify TypeScript types are correct (no 'any' leaks)
7. Verify error handling in Firestore operations

Return JSON with: passed (boolean), components (array of {file, status, issues}), crudComplete (boolean), hooksComplete (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Read all Firestore-related files', 'Check completeness', 'Return JSON'],
      outputFormat: 'JSON with passed, components, crudComplete, hooksComplete'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, components: { type: 'array' }, crudComplete: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'firestore', `iteration-${args.iteration}`]
}));

export const uiPagesCheckTask = defineTask('ui-pages-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'UI pages and routing check',
  description: 'Verify all pages render without errors and routing works',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Verify ALL UI pages and routing in the FPL Picker app at /Users/eyaldavid/fpl picker/frontend.

Check every page:
1. Read src/app/page.tsx - Dashboard/main page
2. Read src/app/optimizer/page.tsx - Optimizer page
3. Read src/app/layout.tsx - Root layout
4. Check src/components/ - all components exist and are imported correctly
5. Verify no broken imports (grep for imports that reference non-existent files)
6. Check that all pages export default components
7. Verify the navigation works (links between pages)
8. Check for any hardcoded localhost URLs in UI components (should use api-client)
9. Verify responsive layout classes
10. Check error boundaries and loading states

Return JSON with: passed (boolean), pages (array of {path, component, status, issues}), brokenImports (array), totalComponents (number)`,
      context: { iteration: args.iteration },
      instructions: ['Check every page and component', 'Look for broken imports', 'Return JSON'],
      outputFormat: 'JSON with passed, pages, brokenImports, totalComponents'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, pages: { type: 'array' }, brokenImports: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'ui', `iteration-${args.iteration}`]
}));

export const mainPagePlayersCheckTask = defineTask('main-page-players-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Main page player loading end-to-end check',
  description: 'Verify the main page can actually load and display players',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'End-to-end tester',
      task: `End-to-end verification that the main page of FPL Picker can load players.

The app is at /Users/eyaldavid/fpl picker.

1. Verify backend is running: curl -s 'http://localhost:8000/api/data/players?limit=3'
2. Check the EXACT URL the frontend will use by reading:
   - frontend/.env.local (for dev mode)
   - frontend/src/lib/api-client.ts (baseURL construction)
3. Simulate what the browser does: curl -s -H "Origin: http://localhost:3000" 'http://localhost:8000/api/data/players'
4. Verify CORS headers are present in response
5. Read frontend/src/app/page.tsx and trace the data flow:
   - usePlayers() hook → api.getPlayers() → axios GET /data/players → response.data
6. Check if the response format matches what the component expects (players array)
7. Verify the QueryClientProvider wraps the app (check layout.tsx/providers)
8. Check if there are any client-side environment variable issues (NEXT_PUBLIC_ prefix)

The KEY question: when a user opens http://localhost:3000, will the main page load players successfully?

Return JSON with: passed (boolean), endToEndWorking (boolean), dataFlowChain (array of steps), issues (array), backendResponse (snippet)`,
      context: { iteration: args.iteration },
      instructions: ['Actually run curl commands', 'Trace the full data flow', 'Return JSON'],
      outputFormat: 'JSON with passed, endToEndWorking, dataFlowChain, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, endToEndWorking: { type: 'boolean' }, dataFlowChain: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'e2e', `iteration-${args.iteration}`]
}));

export const qualityScoringTask = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Quality scoring (iteration ${args.iteration})`,
  description: 'Score quality across all dimensions',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior QA lead',
      task: `Score the FPL Picker app quality - deep and broad assessment.

Check results from iteration ${args.iteration}:
- TypeScript: ${JSON.stringify(args.typeCheck)}
- Build: ${JSON.stringify(args.buildCheck)}
- Backend endpoints: ${JSON.stringify(args.backendCheck)}
- API connectivity: ${JSON.stringify(args.apiConnectivity)}
- Firestore: ${JSON.stringify(args.firestoreCheck)}
- UI pages: ${JSON.stringify(args.uiPagesCheck)}
- Main page players: ${JSON.stringify(args.mainPageCheck)}

Target quality: ${args.targetQuality}

Score 0-100 across dimensions:
- TypeScript (10%): Zero type errors?
- Build (10%): Static export succeeds?
- Backend Endpoints (15%): All endpoints respond correctly? CORS headers?
- API Connectivity (20%): Frontend can reach backend? Correct URL chain?
- Firestore (10%): Complete CRUD? Hooks? UI?
- UI Pages (10%): All pages render? No broken imports? Error states?
- Main Page Players (20%): End-to-end player loading works?
- Code Quality (5%): Clean code, no dead code?

Be STRICT. The main page MUST load players for score >= 90.`,
      context: { iteration: args.iteration, targetQuality: args.targetQuality },
      instructions: ['Score each dimension', 'Calculate weighted overall', 'Be strict'],
      outputFormat: 'JSON with overallScore, scores, summary, recommendations, criticalIssues'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore', 'summary'],
      properties: { overallScore: { type: 'number' }, scores: { type: 'object' }, summary: { type: 'string' }, recommendations: { type: 'array' }, criticalIssues: { type: 'array' } }
    }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality-scoring', `iteration-${args.iteration}`]
}));

export const fixIterationIssuesTask = defineTask('fix-iteration-issues', (args, taskCtx) => ({
  kind: 'agent',
  title: `Fix issues from iteration ${args.iteration}`,
  description: 'Fix any issues found during quality checks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior engineer',
      task: `Fix ALL issues found in quality iteration ${args.iteration} of the FPL Picker app.

Quality score result: ${JSON.stringify(args.qualityScore)}

The app is at /Users/eyaldavid/fpl picker.

Fix every issue listed in criticalIssues and recommendations. Actually edit the files.
Then verify fixes compile: cd frontend && npx tsc --noEmit

Return JSON with: fixesApplied (array of {file, change}), verified (boolean)`,
      context: { iteration: args.iteration, qualityScore: args.qualityScore },
      instructions: ['Fix all issues', 'Actually edit files', 'Verify compilation'],
      outputFormat: 'JSON with fixesApplied, verified'
    },
    outputSchema: { type: 'object', required: ['fixesApplied'], properties: { fixesApplied: { type: 'array' }, verified: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['fix', `iteration-${args.iteration}`]
}));

export const finalReviewTask = defineTask('final-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Final comprehensive review',
  description: 'Final assessment of all fixes and quality',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer',
      task: `Final comprehensive review of the FPL Picker app after all fixes.

Converged: ${args.converged}
Quality: ${args.currentQuality}/${args.targetQuality}
Iterations: ${args.iterations}
Last quality result: ${JSON.stringify(args.lastQualityResult)}

Verify the core requirement: the main page at http://localhost:3000 can load and display players when the backend is running at localhost:8000.

Also verify: TypeScript clean, build works, all backend endpoints work, Firestore integration complete, UI pages render correctly.

Provide final verdict.`,
      context: args,
      instructions: ['Review all results', 'Provide verdict'],
      outputFormat: 'JSON with verdict, approved, confidence, strengths, concerns'
    },
    outputSchema: {
      type: 'object',
      required: ['verdict', 'approved'],
      properties: { verdict: { type: 'string' }, approved: { type: 'boolean' }, confidence: { type: 'number' }, strengths: { type: 'array' }, concerns: { type: 'array' } }
    }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['final-review']
}));
