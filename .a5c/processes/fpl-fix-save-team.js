/**
 * @process fpl-fix-save-team
 * @description Fix Firestore save team functionality - database not provisioned on fpl-picker-app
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

  // PHASE 1: FIX FIRESTORE CONFIG
  const fixes = await ctx.task(fixFirestoreConfigTask, { projectName });

  // PHASE 2: ADD ERROR LOGGING
  const errorLogging = await ctx.task(improveErrorHandlingTask, { projectName, fixes });

  // PHASE 3: REBUILD AND REDEPLOY
  const deploy = await ctx.task(rebuildRedeployTask, { projectName });

  // PHASE 4: QUALITY CONVERGENCE
  let iteration = 0;
  let converged = false;
  let lastQuality = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    const [
      firestoreCheck,
      saveFlowCheck,
      loadTeamsCheck,
      buildCheck,
      deployCheck
    ] = await ctx.parallel.all([
      () => ctx.task(firestoreConnectivityCheckTask, { iteration, projectName }),
      () => ctx.task(saveFlowCheckTask, { iteration, projectName }),
      () => ctx.task(loadTeamsCheckTask, { iteration, projectName }),
      () => ctx.task(buildCheckTask, { iteration, projectName }),
      () => ctx.task(deployedSiteCheckTask, { iteration, projectName })
    ]);

    const qualityScore = await ctx.task(qualityScoringTask, {
      iteration, projectName, targetQuality,
      firestoreCheck, saveFlowCheck, loadTeamsCheck, buildCheck, deployCheck
    });

    lastQuality = qualityScore;
    if (qualityScore.overallScore >= targetQuality) {
      converged = true;
    } else {
      await ctx.task(fixIterationIssuesTask, { iteration, projectName, qualityScore });
      await ctx.task(rebuildRedeployTask, { projectName });
    }
  }

  // PHASE 5: FINAL REVIEW
  const finalReview = await ctx.task(finalReviewTask, {
    projectName, converged,
    currentQuality: lastQuality?.overallScore || 0,
    targetQuality, iterations: iteration, lastQuality
  });

  await ctx.breakpoint({
    question: `Quality: ${lastQuality?.overallScore}/${targetQuality}. ${finalReview.verdict}. Approve?`,
    title: 'Final Review',
    context: {}
  });

  return { success: converged, iterations: iteration, finalQuality: lastQuality?.overallScore || 0 };
}

// TASK DEFINITIONS

export const fixFirestoreConfigTask = defineTask('fix-firestore-config', (args, taskCtx) => ({
  kind: 'agent', title: 'Fix Firestore configuration - point to working database',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Firebase engineer',
      task: `Fix the Firestore save team functionality in the FPL Picker app at /Users/eyaldavid/fpl picker.

ROOT CAUSE: The fpl-picker-app Firebase project does NOT have Firestore (default) database provisioned, and billing cannot be enabled on that project to create it. The finance-categorizer-fbbb1 project HAS a working Firestore database.

SOLUTION: Use a secondary Firebase app for Firestore that points to the finance-categorizer-fbbb1 project.

Steps:
1. Read /Users/eyaldavid/fpl picker/frontend/src/lib/firebase.ts
2. Modify it to initialize TWO Firebase apps:
   - Primary app (fpl-picker-app) for hosting/auth (keep existing)
   - Secondary app (finance-categorizer-fbbb1) for Firestore
3. Export the Firestore db from the secondary app

The secondary Firebase config:
{
  "apiKey": "AIzaSyD_KCBissWvOnuygVQIGXKRp5xEOvMugo0",
  "authDomain": "finance-categorizer-fbbb1.firebaseapp.com",
  "projectId": "finance-categorizer-fbbb1",
  "storageBucket": "finance-categorizer-fbbb1.firebasestorage.app",
  "messagingSenderId": "567427318686",
  "appId": "1:567427318686:web:fba03da31b02b6313b0c8f"
}

Update firebase.ts to:
- Keep the fpl-picker-app initialization as "app"
- Add a second Firebase app initialization with name "firestore-app" pointing to finance-categorizer-fbbb1
- Export db from the firestore-app: getFirestore(firestoreApp)
- Make sure to handle hot-reload (check getApps() for the named app)

4. Read /Users/eyaldavid/fpl picker/frontend/src/lib/firestore.ts - verify it imports db from firebase.ts (it should work as-is)
5. Run TypeScript check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Actually edit the files. Return JSON with filesChanged, summary.`,
      context: { projectName: args.projectName },
      instructions: ['Actually edit firebase.ts', 'Verify with tsc', 'Return JSON'],
      outputFormat: 'JSON with filesChanged, summary'
    },
    outputSchema: { type: 'object', required: ['filesChanged', 'summary'], properties: { filesChanged: { type: 'array' }, summary: { type: 'string' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['fix', 'firestore']
}));

export const improveErrorHandlingTask = defineTask('improve-error-handling', (args, taskCtx) => ({
  kind: 'agent', title: 'Improve save team error handling',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend engineer',
      task: `Improve error handling for the save team functionality in /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx.

Currently the save error just shows "Failed to save team. Please try again." with no details.

1. Read /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx
2. Find the handleSaveImportedTeam and handleSaveOptimizedTeam functions
3. Update the onError callbacks to include the actual error message:
   - Change: onError: () => showSaveMessage("error", "Failed to save team. Please try again.")
   - To: onError: (err) => showSaveMessage("error", \`Failed to save team: \${err.message}\`)
4. Do this for BOTH save functions (imported team and optimized team)
5. Run TypeScript check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Actually edit the file. Return JSON with filesChanged, summary.`,
      context: { projectName: args.projectName },
      instructions: ['Edit optimizer/page.tsx', 'Verify with tsc', 'Return JSON'],
      outputFormat: 'JSON with filesChanged, summary'
    },
    outputSchema: { type: 'object', required: ['filesChanged', 'summary'], properties: { filesChanged: { type: 'array' }, summary: { type: 'string' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['fix', 'error-handling']
}));

export const rebuildRedeployTask = defineTask('rebuild-redeploy', (args, taskCtx) => ({
  kind: 'agent', title: 'Rebuild and redeploy to Firebase',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Rebuild the FPL Picker frontend and redeploy to Firebase.

The app is at /Users/eyaldavid/fpl picker.

IMPORTANT: .env.local overrides .env.production in Next.js, so you MUST set the env var explicitly.

Steps:
1. cd "/Users/eyaldavid/fpl picker/frontend" && NEXT_PUBLIC_API_URL=https://fpl-picker-backend-567427318686.us-east1.run.app/api npm run build
2. Verify the build output: ls frontend/out/ (should have optimizer.html)
3. cd "/Users/eyaldavid/fpl picker" && firebase deploy --only hosting
4. Verify deployment: curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer'

Return JSON with: deployed (boolean), buildSuccess (boolean), firebaseUrl (string), errors (array)`,
      context: { projectName: args.projectName },
      instructions: ['Run all commands', 'Return JSON'],
      outputFormat: 'JSON with deployed, buildSuccess, firebaseUrl, errors'
    },
    outputSchema: { type: 'object', required: ['deployed'], properties: { deployed: { type: 'boolean' }, buildSuccess: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['deploy']
}));

export const firestoreConnectivityCheckTask = defineTask('firestore-connectivity-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Firestore connectivity check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Firebase QA engineer',
      task: `Verify Firestore connectivity for the FPL Picker app at /Users/eyaldavid/fpl picker.

1. Read frontend/src/lib/firebase.ts - verify it points to finance-categorizer-fbbb1 for Firestore
2. Read frontend/src/lib/firestore.ts - verify CRUD functions use the correct db instance
3. Test Firestore REST API (with gcloud auth):
   TOKEN=$(gcloud auth print-access-token) && curl -s -H "Authorization: Bearer $TOKEN" 'https://firestore.googleapis.com/v1/projects/finance-categorizer-fbbb1/databases/(default)/documents/teams?pageSize=3'
4. Test writing a document:
   TOKEN=$(gcloud auth print-access-token) && curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"fields":{"name":{"stringValue":"test-team"},"source":{"stringValue":"test"}}}' 'https://firestore.googleapis.com/v1/projects/finance-categorizer-fbbb1/databases/(default)/documents/teams'
5. Verify Firestore security rules allow client writes:
   Read /Users/eyaldavid/fpl picker/firestore.rules
6. Deploy rules if needed: cd "/Users/eyaldavid/fpl picker" && firebase deploy --only firestore:rules --project finance-categorizer-fbbb1 2>&1 || echo "Rules deploy may need manual setup"

Return JSON: passed (boolean), checks (array of {check, status, details}), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Test actual Firestore connectivity', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, checks: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'firestore', `iteration-${args.iteration}`]
}));

export const saveFlowCheckTask = defineTask('save-flow-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Save team flow check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration tester',
      task: `Verify the save team flow in the FPL Picker optimizer page at /Users/eyaldavid/fpl picker.

1. Read frontend/src/app/optimizer/page.tsx - find handleSaveImportedTeam and handleSaveOptimizedTeam
2. Read frontend/src/hooks/useFirestore.ts - verify useSaveTeam hook
3. Read frontend/src/lib/firestore.ts - verify saveTeam function
4. Read frontend/src/lib/firebase.ts - verify Firestore initialization points to correct project
5. Read frontend/src/components/SavedTeams.tsx - verify saved teams display component
6. Verify the data flow: button click -> mutation -> firestore.saveTeam -> addDoc -> Firestore
7. Check error handling: does onError show meaningful errors?
8. Check that the SavedTeams component queries from the same Firestore database

Return JSON: passed (boolean), flowSteps (array of {step, status, details}), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Trace entire save flow', 'Return JSON'],
      outputFormat: 'JSON with passed, flowSteps, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, flowSteps: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'save-flow', `iteration-${args.iteration}`]
}));

export const loadTeamsCheckTask = defineTask('load-teams-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Load saved teams check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA tester',
      task: `Verify loading saved teams works in the FPL Picker optimizer page at /Users/eyaldavid/fpl picker.

1. Read frontend/src/components/SavedTeams.tsx - check how teams are loaded and displayed
2. Read frontend/src/hooks/useFirestore.ts - verify useSavedTeams hook
3. Read frontend/src/lib/firestore.ts - verify getTeams function
4. Verify the query uses orderBy("createdAt", "desc")
5. Check the SavedTeams component handles: loading state, empty state, error state, teams list
6. Check delete team functionality (useDeleteTeam)
7. Check rename team functionality (useUpdateTeamName)
8. Check load team into optimizer (onLoadTeam callback)

Return JSON: passed (boolean), checks (array of {check, status, details}), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Check all load/display flows', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, checks: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'load-teams', `iteration-${args.iteration}`]
}));

export const buildCheckTask = defineTask('build-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Build and TypeScript check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Build engineer',
      task: `Verify the FPL Picker frontend builds correctly after Firestore changes.

1. cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1; echo "EXIT:$?"
2. Verify the build output exists: ls "/Users/eyaldavid/fpl picker/frontend/out/"
3. Check firebase.ts has the correct dual-app config: cat "/Users/eyaldavid/fpl picker/frontend/src/lib/firebase.ts"

Return JSON: passed (boolean), tsErrors (number), buildExists (boolean), firebaseConfigCorrect (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Run checks', 'Return JSON'],
      outputFormat: 'JSON with passed, tsErrors, buildExists, firebaseConfigCorrect'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, tsErrors: { type: 'number' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'build', `iteration-${args.iteration}`]
}));

export const deployedSiteCheckTask = defineTask('deployed-site-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Deployed site Firestore verification',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Site reliability engineer',
      task: `Verify the deployed FPL Picker site can connect to Firestore.

1. curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer' (should be 200)
2. Check the deployed JS bundle references finance-categorizer-fbbb1:
   curl -s 'https://fpl-picker-app.web.app/optimizer' | grep -c "finance-categorizer-fbbb1"
3. Verify the Firestore API is accessible from browser (check for CORS):
   curl -s -H "Origin: https://fpl-picker-app.web.app" -I 'https://firestore.googleapis.com/v1/projects/finance-categorizer-fbbb1/databases/(default)/documents/teams?pageSize=1' 2>&1 | grep -i access-control
4. Test that the optimizer page loads correctly with all components

Return JSON: passed (boolean), checks (array of {check, status, details}), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Test deployed site', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, checks: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'deployment', `iteration-${args.iteration}`]
}));

export const qualityScoringTask = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent', title: `Quality scoring (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA lead',
      task: `Score quality of the FPL Picker save team fix.

Results from iteration ${args.iteration}:
- Firestore connectivity: ${JSON.stringify(args.firestoreCheck)}
- Save flow: ${JSON.stringify(args.saveFlowCheck)}
- Load teams: ${JSON.stringify(args.loadTeamsCheck)}
- Build: ${JSON.stringify(args.buildCheck)}
- Deployed site: ${JSON.stringify(args.deployCheck)}

Target: ${args.targetQuality}

Score 0-100:
- Firestore Connectivity (25%): Can write/read from Firestore? Correct project?
- Save Flow (25%): Complete save chain works? Error handling present?
- Load Teams (20%): Teams load correctly? Delete/rename work?
- Build (15%): TypeScript clean? Build succeeds?
- Deployed Site (15%): Deployed site connects to correct Firestore?

Be STRICT. Save team MUST actually work end-to-end.`,
      context: { iteration: args.iteration, targetQuality: args.targetQuality },
      instructions: ['Score each dimension', 'Calculate weighted overall'],
      outputFormat: 'JSON with overallScore, scores, summary, criticalIssues, recommendations'
    },
    outputSchema: { type: 'object', required: ['overallScore', 'summary'], properties: { overallScore: { type: 'number' }, scores: { type: 'object' }, summary: { type: 'string' }, criticalIssues: { type: 'array' }, recommendations: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality-scoring', `iteration-${args.iteration}`]
}));

export const fixIterationIssuesTask = defineTask('fix-iteration-issues', (args, taskCtx) => ({
  kind: 'agent', title: `Fix issues from iteration ${args.iteration}`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior engineer',
      task: `Fix ALL issues found in iteration ${args.iteration} of the FPL Picker save team functionality.

Quality result: ${JSON.stringify(args.qualityScore)}

The app is at /Users/eyaldavid/fpl picker. Actually edit files and fix every issue.
Then verify: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Return JSON: fixesApplied (array), verified (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Fix all issues', 'Actually edit files', 'Verify'],
      outputFormat: 'JSON with fixesApplied, verified'
    },
    outputSchema: { type: 'object', required: ['fixesApplied'], properties: { fixesApplied: { type: 'array' }, verified: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['fix', `iteration-${args.iteration}`]
}));

export const finalReviewTask = defineTask('final-review', (args, taskCtx) => ({
  kind: 'agent', title: 'Final review',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer',
      task: `Final review. Converged: ${args.converged}. Quality: ${args.currentQuality}/${args.targetQuality}. Iterations: ${args.iterations}.
Last result: ${JSON.stringify(args.lastQuality)}
Provide verdict.`,
      context: args,
      instructions: ['Review', 'Verdict'],
      outputFormat: 'JSON with verdict, approved, confidence, strengths, concerns'
    },
    outputSchema: { type: 'object', required: ['verdict', 'approved'], properties: { verdict: { type: 'string' }, approved: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['final-review']
}));
