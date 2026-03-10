/**
 * @process fpl-fix-backend-errors
 * @description Fix all backend-related errors in the FPL Picker app and deep test to quality >= 90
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
  // PHASE 1: FIX ALL BACKEND CONFIG ISSUES
  // ==========================================================================

  const fixes = await ctx.task(fixAllBackendIssuesTask, {
    projectName
  });

  // Verify fixes compile and backend starts
  const fixVerification = await ctx.task(verifyFixesTask, {
    projectName,
    fixes
  });

  await ctx.breakpoint({
    question: `Backend fixes applied and verified: ${fixVerification.verified ? 'YES' : 'NO'}. Issues remaining: ${fixVerification.issues?.length || 0}. Continue to deep testing?`,
    title: 'Backend Fixes Verification',
    context: { runId: ctx.runId }
  });

  // ==========================================================================
  // PHASE 2: REBUILD AND REDEPLOY
  // ==========================================================================

  const redeploy = await ctx.task(rebuildAndRedeployTask, {
    projectName,
    fixes
  });

  // ==========================================================================
  // PHASE 3: QUALITY CONVERGENCE LOOP (target >= 90)
  // ==========================================================================

  let iteration = 0;
  let currentQuality = 0;
  let converged = false;
  const iterationResults = [];

  while (iteration < maxIterations && !converged) {
    iteration++;

    // Deep parallel testing
    const [typeCheck, buildCheck, backendCheck, apiFlowCheck, firestoreCheck] = await ctx.parallel.all([
      () => ctx.task(typeCheckTask, { projectName, iteration }),
      () => ctx.task(buildCheckTask, { projectName, iteration }),
      () => ctx.task(backendStartCheckTask, { projectName, iteration }),
      () => ctx.task(apiFlowCheckTask, { projectName, iteration }),
      () => ctx.task(firestoreFlowCheckTask, { projectName, iteration })
    ]);

    // Quality scoring
    const qualityScore = await ctx.task(deepQualityScoringTask, {
      projectName,
      iteration,
      typeCheck,
      buildCheck,
      backendCheck,
      apiFlowCheck,
      firestoreCheck,
      targetQuality
    });

    currentQuality = qualityScore.overallScore || 0;

    iterationResults.push({
      iteration,
      quality: currentQuality,
      typeCheck,
      buildCheck,
      backendCheck,
      apiFlowCheck,
      firestoreCheck,
      qualityScore
    });

    if (currentQuality >= targetQuality) {
      converged = true;
    } else if (iteration < maxIterations) {
      const iterFixes = await ctx.task(applyIterationFixesTask, {
        projectName,
        iteration,
        qualityScore,
        typeCheck,
        buildCheck,
        backendCheck,
        apiFlowCheck,
        firestoreCheck
      });

      await ctx.breakpoint({
        question: `Quality iteration ${iteration}: ${currentQuality}/${targetQuality}. Fixes applied. Continue?`,
        title: `Quality Iteration ${iteration}`,
        context: { runId: ctx.runId }
      });
    }
  }

  // ==========================================================================
  // PHASE 4: FINAL REVIEW
  // ==========================================================================

  const finalReview = await ctx.task(finalReviewTask, {
    projectName,
    iterationResults,
    converged,
    currentQuality,
    targetQuality
  });

  await ctx.breakpoint({
    question: `Deep testing complete. Quality: ${currentQuality}/${targetQuality}. ${finalReview.verdict}. Approve?`,
    title: 'Final Deep Test Review',
    context: { runId: ctx.runId }
  });

  return {
    success: converged,
    iterations: iteration,
    finalQuality: currentQuality,
    targetQuality,
    converged,
    iterationResults,
    finalReview
  };
}

// ============================================================================
// TASK DEFINITIONS
// ============================================================================

export const fixAllBackendIssuesTask = defineTask('fix-all-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix all backend configuration and connectivity issues',
  description: 'Fix env vars, CORS, API client config, and ensure backend-frontend connectivity',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack DevOps engineer',
      task: `Fix ALL backend-related errors in the FPL Picker app at /Users/eyaldavid/fpl picker.

IDENTIFIED ISSUES TO FIX:

1. FIX .env.production - Update NEXT_PUBLIC_API_URL from localhost to actual backend URL:
   - Read /Users/eyaldavid/fpl picker/frontend/.env.production
   - The app is meant to work locally in dev mode (backend on localhost:8000)
   - For production (Firebase Hosting), the frontend needs to hit the backend directly
   - Since there's no Railway deployment yet, configure the API URL correctly for LOCAL DEV first
   - Update the .env (not .env.production) or .env.local for local development: NEXT_PUBLIC_API_URL=http://localhost:8000/api
   - For .env.production: leave a clear TODO but set it to empty string so the fallback "/api" isn't used and errors are obvious

2. FIX API CLIENT to handle both local dev and production:
   - Read /Users/eyaldavid/fpl picker/frontend/src/lib/api-client.ts
   - The API client should work in BOTH scenarios:
     a) Local dev: Next.js dev server with rewrites proxying /api/* to backend
     b) Production static export: direct URL to deployed backend
   - Make sure the baseURL logic handles both cases correctly
   - If NEXT_PUBLIC_API_URL is set, use it directly
   - If not set (local dev with next dev), use "/api" which gets proxied by rewrites

3. FIX BACKEND CORS to accept Firebase Hosting origin:
   - Read /Users/eyaldavid/fpl picker/backend/app/config.py
   - Add "https://fpl-picker-app.web.app" and "https://fpl-picker-app.firebaseapp.com" to cors_origins default list
   - Also keep localhost origins for local dev
   - Read /Users/eyaldavid/fpl picker/backend/app/main.py to check how CORS middleware is set up

4. FIX NEXT.JS CONFIG - remove dead rewrites warning:
   - Read /Users/eyaldavid/fpl picker/frontend/next.config.ts
   - The rewrites() function is ignored in static export mode but causes warnings
   - Conditionally apply rewrites only when NOT in export mode, or just document the behavior

5. FIX BACKEND STARTUP - verify it starts cleanly:
   - Read /Users/eyaldavid/fpl picker/backend/app/main.py
   - Run: cd "/Users/eyaldavid/fpl picker" && source backend/.venv/bin/activate && python -c "from backend.app.main import app; print('Backend imports OK')" 2>&1
   - If there are import errors, fix them

6. VERIFY FRONTEND BUILDS:
   - Run: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1 | tail -20
   - Fix any TypeScript errors

IMPORTANT: Actually edit all files and run all commands. Return summary of all changes.`,
      context: { projectName: args.projectName },
      instructions: [
        'Fix .env.production and .env files',
        'Fix API client baseURL logic',
        'Fix backend CORS origins',
        'Fix next.config.ts rewrites',
        'Verify backend starts',
        'Verify frontend compiles',
        'Return all changes made'
      ],
      outputFormat: 'JSON with filesModified (array), fixesApplied (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['fixesApplied', 'summary'],
      properties: {
        filesModified: { type: 'array', items: { type: 'string' } },
        fixesApplied: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fixes', 'backend', 'config']
}));

export const verifyFixesTask = defineTask('verify-fixes', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify all backend fixes',
  description: 'Check that fixes compile, backend starts, and API client is configured correctly',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify all backend fixes in the FPL Picker app at /Users/eyaldavid/fpl picker:

1. Read and verify /Users/eyaldavid/fpl picker/frontend/.env.production
2. Read and verify /Users/eyaldavid/fpl picker/frontend/src/lib/api-client.ts - check baseURL logic
3. Read and verify /Users/eyaldavid/fpl picker/backend/app/config.py - check CORS origins include Firebase domains
4. Read and verify /Users/eyaldavid/fpl picker/backend/app/main.py - check CORS middleware
5. Run: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1 | tail -20
6. Run: cd "/Users/eyaldavid/fpl picker" && source backend/.venv/bin/activate && python -c "from backend.app.main import app; print('OK')" 2>&1
7. Fix any remaining issues

Return verified: true/false and issues.`,
      context: { projectName: args.projectName },
      instructions: ['Verify all config files', 'Type check frontend', 'Import check backend', 'Fix issues'],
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
  labels: ['verification']
}));

export const rebuildAndRedeployTask = defineTask('rebuild-redeploy', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Rebuild frontend and redeploy to Firebase',
  description: 'Build the frontend with fixed config and redeploy to Firebase Hosting',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Rebuild and redeploy the FPL Picker frontend at /Users/eyaldavid/fpl picker.

1. Build: cd "/Users/eyaldavid/fpl picker/frontend" && npm run build 2>&1 | tail -30
2. If build fails, fix the errors and rebuild
3. Deploy: cd "/Users/eyaldavid/fpl picker" && firebase deploy --only hosting 2>&1
4. Also try deploying Firestore rules: firebase deploy --only firestore:rules 2>&1

Return build and deploy status.`,
      context: { projectName: args.projectName },
      instructions: ['Build frontend', 'Deploy to Firebase', 'Return status'],
      outputFormat: 'JSON with buildSuccess (boolean), deploySuccess (boolean), deployedUrl (string), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['buildSuccess', 'summary'],
      properties: {
        buildSuccess: { type: 'boolean' },
        deploySuccess: { type: 'boolean' },
        deployedUrl: { type: 'string' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['rebuild', 'deploy']
}));

export const typeCheckTask = defineTask('type-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'TypeScript type check',
  description: 'Run tsc --noEmit and fix any errors',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Run TypeScript type check on FPL Picker frontend:
cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1
Fix any errors found. Return passed: true/false and issues.`,
      context: { iteration: args.iteration },
      instructions: ['Type check', 'Fix errors', 'Report'],
      outputFormat: 'JSON with passed (boolean), errorCount (number), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' }, errorCount: { type: 'number' }, issues: { type: 'array' }, fixes: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'typecheck', `iteration-${args.iteration}`]
}));

export const buildCheckTask = defineTask('build-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend build check',
  description: 'Build frontend and verify output',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Build the FPL Picker frontend and verify output:
1. cd "/Users/eyaldavid/fpl picker/frontend" && npm run build 2>&1 | tail -30
2. Verify /out directory exists with html files
3. Fix any build errors
Return passed: true/false.`,
      context: { iteration: args.iteration },
      instructions: ['Build', 'Verify output', 'Fix errors'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' }, issues: { type: 'array' }, fixes: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'build', `iteration-${args.iteration}`]
}));

export const backendStartCheckTask = defineTask('backend-start-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Backend startup check',
  description: 'Verify backend imports correctly and can start',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Check the FPL Picker backend starts correctly at /Users/eyaldavid/fpl picker:
1. Run: cd "/Users/eyaldavid/fpl picker" && source backend/.venv/bin/activate && python -c "from backend.app.main import app; print('Backend app OK')" 2>&1
2. Check CORS config: python -c "from backend.app.config import get_settings; s=get_settings(); print('CORS:', s.cors_origins)" 2>&1
3. Check all routers registered: python -c "from backend.app.api.router import api_router; print('Routes:', [r.path for r in api_router.routes])" 2>&1
4. Read backend/app/config.py to verify CORS includes Firebase domains
5. Fix any import or config errors
Return passed: true/false.`,
      context: { iteration: args.iteration },
      instructions: ['Check backend imports', 'Check CORS config', 'Check routes', 'Fix errors'],
      outputFormat: 'JSON with passed (boolean), corsOrigins (array), routes (array), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' }, corsOrigins: { type: 'array' }, routes: { type: 'array' }, issues: { type: 'array' }, fixes: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'backend', `iteration-${args.iteration}`]
}));

export const apiFlowCheckTask = defineTask('api-flow-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'API data flow check',
  description: 'Verify API client, hooks, and data flow are correctly configured',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration QA engineer',
      task: `Check the API data flow in the FPL Picker app at /Users/eyaldavid/fpl picker:
1. Read frontend/src/lib/api-client.ts - verify baseURL handles both dev and production
2. Read frontend/.env.production - verify it has a real backend URL (not localhost)
3. Read frontend/.env or .env.local - verify local dev config
4. Read frontend/src/hooks/useApi.ts - verify hooks call correct API methods
5. Read frontend/next.config.ts - verify config makes sense for both dev and export modes
6. Trace the full flow: env var -> api-client -> hooks -> component
7. Check for any broken imports or missing methods
8. Fix any issues

Return passed: true/false and issues.`,
      context: { iteration: args.iteration },
      instructions: ['Trace API flow end-to-end', 'Check env vars', 'Check imports', 'Fix issues'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' }, issues: { type: 'array' }, fixes: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'api-flow', `iteration-${args.iteration}`]
}));

export const firestoreFlowCheckTask = defineTask('firestore-flow-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Firestore integration check',
  description: 'Verify Firestore service, hooks, and UI are correctly wired',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration QA engineer',
      task: `Check Firestore integration in the FPL Picker app at /Users/eyaldavid/fpl picker:
1. Read frontend/src/lib/firebase.ts - verify Firebase init
2. Read frontend/src/lib/firestore.ts - verify CRUD operations
3. Read frontend/src/hooks/useFirestore.ts - verify hooks
4. Read frontend/src/components/SavedTeams.tsx - verify component uses hooks
5. Read frontend/src/app/optimizer/page.tsx - verify save buttons work
6. Check type consistency across all modules
7. Fix any issues

Return passed: true/false.`,
      context: { iteration: args.iteration },
      instructions: ['Verify Firestore flow', 'Check types', 'Fix issues'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' }, issues: { type: 'array' }, fixes: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'firestore', `iteration-${args.iteration}`]
}));

export const deepQualityScoringTask = defineTask('deep-quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Deep quality scoring (iteration ${args.iteration})`,
  description: 'Score quality across all dimensions - target >= 90',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior QA lead',
      task: `Score the FPL Picker app quality after backend fixes:

TypeScript check: ${JSON.stringify(args.typeCheck)}
Build check: ${JSON.stringify(args.buildCheck)}
Backend startup: ${JSON.stringify(args.backendCheck)}
API flow: ${JSON.stringify(args.apiFlowCheck)}
Firestore flow: ${JSON.stringify(args.firestoreCheck)}
Target: ${args.targetQuality}

Score 0-100 across dimensions:
- TypeScript (15%): Zero type errors?
- Build (15%): Frontend builds to static export?
- Backend (20%): Starts clean, CORS configured for Firebase?
- API Flow (25%): Correct env vars, API client handles dev+prod, hooks wired?
- Firestore (15%): Complete CRUD, hooks, UI integration?
- Overall Code Quality (10%): No dead code, proper error handling?

Be STRICT. Only give >= 90 if ALL checks pass with no issues.`,
      context: args,
      instructions: ['Score each dimension', 'Calculate weighted overall', 'Be strict - target is 90'],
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

export const applyIterationFixesTask = defineTask('apply-iteration-fixes', (args, taskCtx) => ({
  kind: 'agent',
  title: `Apply fixes (iteration ${args.iteration})`,
  description: 'Fix issues found in quality checks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer',
      task: `Fix all issues found in quality checks for FPL Picker at /Users/eyaldavid/fpl picker:

Quality score: ${JSON.stringify(args.qualityScore)}
TypeScript: ${JSON.stringify(args.typeCheck)}
Build: ${JSON.stringify(args.buildCheck)}
Backend: ${JSON.stringify(args.backendCheck)}
API flow: ${JSON.stringify(args.apiFlowCheck)}
Firestore: ${JSON.stringify(args.firestoreCheck)}

Fix ALL issues. Focus on critical issues first. Then rebuild:
cd "/Users/eyaldavid/fpl picker/frontend" && npm run build 2>&1 | tail -20

Return summary of fixes.`,
      context: args,
      instructions: ['Fix critical issues', 'Fix recommendations', 'Rebuild', 'Return summary'],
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
  title: 'Final deep test review',
  description: 'Final assessment of all fixes and quality',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer',
      task: `Final review of FPL Picker backend fixes:

Converged: ${args.converged}
Quality: ${args.currentQuality}/${args.targetQuality}
Iterations: ${args.iterationResults?.length || 0}

Verify:
1. No TypeScript errors
2. Frontend builds as static export
3. Backend starts with correct CORS (includes Firebase domains)
4. API client handles both local dev and production
5. Firestore integration complete
6. All env vars properly configured

Provide verdict.`,
      context: args,
      instructions: ['Review all results', 'Provide verdict'],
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
