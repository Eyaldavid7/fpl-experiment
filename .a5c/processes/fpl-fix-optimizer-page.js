/**
 * @process fpl-fix-optimizer-page
 * @description Fix optimizer page navigation and upload, deep test entire screen, redeploy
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

  // PHASE 1: FIX ALL ISSUES
  const fixes = await ctx.task(fixAllIssuesTask, { projectName });

  // PHASE 2: REBUILD AND REDEPLOY
  const deploy = await ctx.task(rebuildRedeployTask, { projectName, fixes });

  // PHASE 3: QUALITY CONVERGENCE
  let iteration = 0;
  let converged = false;
  let lastQuality = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    const [
      navCheck,
      optimizerUICheck,
      backendCheck,
      uploadCheck,
      buildCheck,
      deployCheck
    ] = await ctx.parallel.all([
      () => ctx.task(navigationCheckTask, { iteration, projectName }),
      () => ctx.task(optimizerUICheckTask, { iteration, projectName }),
      () => ctx.task(backendEndpointsCheckTask, { iteration, projectName }),
      () => ctx.task(uploadFlowCheckTask, { iteration, projectName }),
      () => ctx.task(buildCheckTask, { iteration, projectName }),
      () => ctx.task(deployedSiteCheckTask, { iteration, projectName })
    ]);

    const qualityScore = await ctx.task(qualityScoringTask, {
      iteration, projectName, targetQuality,
      navCheck, optimizerUICheck, backendCheck, uploadCheck, buildCheck, deployCheck
    });

    lastQuality = qualityScore;
    if (qualityScore.overallScore >= targetQuality) {
      converged = true;
    } else {
      await ctx.task(fixIterationIssuesTask, { iteration, projectName, qualityScore });
      // Redeploy after fixes
      await ctx.task(rebuildRedeployTask, { projectName, fixes: qualityScore });
    }
  }

  // PHASE 4: FINAL REVIEW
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

export const fixAllIssuesTask = defineTask('fix-all-issues', (args, taskCtx) => ({
  kind: 'agent', title: 'Fix optimizer page navigation and upload issues',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior frontend engineer',
      task: `Fix the FPL Picker optimizer page issues at /Users/eyaldavid/fpl picker.

ROOT CAUSE IDENTIFIED:
1. Firebase hosting rewrites ** -> /index.html which OVERRIDES optimizer.html
2. Static export generates optimizer.html (not optimizer/index.html)

FIXES TO APPLY:

FIX 1: Update firebase.json - add cleanUrls and remove the catch-all rewrite:
Read firebase.json first, then replace the hosting config with:
{
  "hosting": {
    "public": "frontend/out",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "cleanUrls": true,
    "rewrites": [{ "source": "**", "destination": "/index.html" }]
  },
  "firestore": {
    "rules": "firestore.rules",
    "indexes": "firestore.indexes.json"
  }
}

The key addition is "cleanUrls": true which tells Firebase to serve optimizer.html when /optimizer is requested, BEFORE falling through to the rewrite.

FIX 2: Verify the optimizer page code is correct:
- Read frontend/src/app/optimizer/page.tsx
- Check that screenshot upload works - the file input, the mutation call
- Check that all imports resolve correctly
- If there are any issues, fix them

FIX 3: Verify next.config.ts is correct for static export

FIX 4: Run TypeScript check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Actually make the changes. Return JSON with filesChanged, summary.`,
      context: { projectName: args.projectName },
      instructions: ['Actually edit files', 'Verify with tsc', 'Return JSON'],
      outputFormat: 'JSON with filesChanged, summary'
    },
    outputSchema: { type: 'object', required: ['filesChanged', 'summary'], properties: { filesChanged: { type: 'array' }, summary: { type: 'string' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['fix']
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
3. Verify the Cloud Run URL is baked in: grep -r "us-east1.run.app" frontend/out/_next/static/ | head -1
4. cd "/Users/eyaldavid/fpl picker" && firebase deploy --only hosting
5. Verify deployment: curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-app.web.app/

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

export const navigationCheckTask = defineTask('navigation-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Navigation and routing check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA tester',
      task: `Test navigation and routing in the FPL Picker app.

1. curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-app.web.app/ (dashboard)
2. curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-app.web.app/optimizer (optimizer page)
3. curl -s https://fpl-picker-app.web.app/optimizer | grep -c "OptimizerPage\\|optimizer\\|Upload\\|Optimize" (verify it's the optimizer page, not dashboard)
4. curl -s https://fpl-picker-app.web.app/optimizer | head -50 (check page title/content)
5. Verify firebase.json has cleanUrls: true - read /Users/eyaldavid/fpl picker/firebase.json
6. Check the built output has optimizer.html: ls /Users/eyaldavid/fpl picker/frontend/out/

Return JSON: passed (boolean), routes (array of {path, status, isCorrectPage}), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Test actual deployed URLs', 'Return JSON'],
      outputFormat: 'JSON with passed, routes, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, routes: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'navigation', `iteration-${args.iteration}`]
}));

export const optimizerUICheckTask = defineTask('optimizer-ui-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Optimizer page UI completeness check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Deep check of the optimizer page UI code at /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx.

Read the FULL file and verify:
1. All imports resolve (check each import path exists)
2. The page exports a default component
3. Screenshot upload UI: file input, preview, submit button
4. Optimization flow: formation selector, budget input, optimize button
5. Results display: PitchView, player cards, captain selection
6. SavedTeams component integration
7. Error states for all async operations
8. Loading states for all async operations
9. The useMutation hooks are properly configured
10. Check for any TypeScript errors: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Return JSON: passed (boolean), sections (array of {name, status, issues}), totalLines (number), importErrors (array)`,
      context: { iteration: args.iteration },
      instructions: ['Read entire optimizer page', 'Check every section', 'Run tsc'],
      outputFormat: 'JSON with passed, sections, totalLines, importErrors'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, sections: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'ui', `iteration-${args.iteration}`]
}));

export const backendEndpointsCheckTask = defineTask('backend-endpoints-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Backend endpoints check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'API tester',
      task: `Test ALL backend endpoints relevant to the optimizer page.
Backend URL: https://fpl-picker-backend-567427318686.us-east1.run.app

1. curl -s 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/health'
2. curl -s 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/data/players?limit=2' | python3 -c "import sys,json;d=json.load(sys.stdin);print(f'Players: {d[\"total\"]}')"
3. curl -s -X POST -H "Content-Type: application/json" -d '{"budget":1000,"formation":"4-4-2"}' 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/optimize/squad' | python3 -c "import sys,json;d=json.load(sys.stdin);print(f'Squad: {len(d.get(\"squad\",[]))} players')"
4. curl -s -H "Origin: https://fpl-picker-app.web.app" -I 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/health' 2>&1 | grep access-control
5. Test the screenshot import endpoint exists (OPTIONS request): curl -s -X OPTIONS -H "Origin: https://fpl-picker-app.web.app" -H "Access-Control-Request-Method: POST" -I 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/screenshot' 2>&1 | grep access-control

Return JSON: passed (boolean), endpoints (array of {path, status, working}), corsWorking (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Test each endpoint', 'Return JSON'],
      outputFormat: 'JSON with passed, endpoints, corsWorking'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, endpoints: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'backend', `iteration-${args.iteration}`]
}));

export const uploadFlowCheckTask = defineTask('upload-flow-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Screenshot upload flow check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration tester',
      task: `Verify the screenshot upload flow in the FPL Picker optimizer page at /Users/eyaldavid/fpl picker.

1. Read frontend/src/app/optimizer/page.tsx - find the screenshot upload section
2. Read frontend/src/hooks/useApi.ts - find useScreenshotImport hook
3. Read frontend/src/lib/api-client.ts - find importScreenshot method
4. Verify the upload endpoint: POST /api/squad-import/screenshot with multipart/form-data
5. Test the backend endpoint accepts file uploads:
   - Create a small test image: python3 -c "from PIL import Image; img=Image.new('RGB',(100,100),'red'); img.save('/tmp/test.png')" 2>/dev/null || echo "PIL not available"
   - If PIL not available, just verify endpoint accepts OPTIONS: curl -s -X OPTIONS -H "Origin: https://fpl-picker-app.web.app" -H "Access-Control-Request-Method: POST" 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/screenshot' -I 2>&1 | grep -i access-control
6. Check the response type (ScreenshotImportResult) matches what the UI expects
7. Read the types file (src/types/index.ts) for ScreenshotImportResult

Return JSON: passed (boolean), flowSteps (array of {step, status}), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Trace entire upload flow', 'Return JSON'],
      outputFormat: 'JSON with passed, flowSteps, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, flowSteps: { type: 'array' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'upload', `iteration-${args.iteration}`]
}));

export const buildCheckTask = defineTask('build-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Build and TypeScript check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Build engineer',
      task: `Verify the FPL Picker frontend builds correctly.

1. cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1; echo "EXIT:$?"
2. cd "/Users/eyaldavid/fpl picker/frontend" && NEXT_PUBLIC_API_URL=https://fpl-picker-backend-567427318686.us-east1.run.app/api npm run build 2>&1 | tail -20
3. ls "/Users/eyaldavid/fpl picker/frontend/out/"
4. Verify optimizer.html exists in output
5. grep -c "us-east1.run.app" "/Users/eyaldavid/fpl picker/frontend/out/_next/static/chunks/"*.js 2>/dev/null || find "/Users/eyaldavid/fpl picker/frontend/out/_next/static" -name "*.js" -exec grep -l "us-east1.run.app" {} \\;

Return JSON: passed (boolean), tsErrors (number), buildSuccess (boolean), optimizerHtmlExists (boolean), apiUrlBakedIn (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Run all checks', 'Return JSON'],
      outputFormat: 'JSON with passed, tsErrors, buildSuccess, optimizerHtmlExists, apiUrlBakedIn'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, tsErrors: { type: 'number' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'build', `iteration-${args.iteration}`]
}));

export const deployedSiteCheckTask = defineTask('deployed-site-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Deployed site verification',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Site reliability engineer',
      task: `Verify the deployed FPL Picker site at https://fpl-picker-app.web.app works correctly.

1. curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/' (should be 200)
2. curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer' (should be 200, NOT redirect to index)
3. curl -s 'https://fpl-picker-app.web.app/optimizer' | grep -c "Optimizer\\|optimize\\|Upload\\|screenshot" (should find optimizer content)
4. curl -s 'https://fpl-picker-app.web.app/optimizer' | grep -v "Dashboard" | grep -c "Squad" (optimizer page should have Squad references)
5. Read /Users/eyaldavid/fpl picker/firebase.json and verify cleanUrls is present
6. Verify backend is reachable from Firebase domain: curl -s -H "Origin: https://fpl-picker-app.web.app" 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/health'

Return JSON: passed (boolean), checks (array of {check, status, details}), optimizerPageServed (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Test live site', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, optimizerPageServed'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' }, checks: { type: 'array' }, optimizerPageServed: { type: 'boolean' } } }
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
      task: `Score quality of the FPL Picker optimizer page fix.

Results from iteration ${args.iteration}:
- Navigation: ${JSON.stringify(args.navCheck)}
- Optimizer UI: ${JSON.stringify(args.optimizerUICheck)}
- Backend: ${JSON.stringify(args.backendCheck)}
- Upload flow: ${JSON.stringify(args.uploadCheck)}
- Build: ${JSON.stringify(args.buildCheck)}
- Deployed site: ${JSON.stringify(args.deployCheck)}

Target: ${args.targetQuality}

Score 0-100:
- Navigation/Routing (25%): /optimizer route works? Firebase serves correct page?
- Optimizer UI (20%): All sections present? Error/loading states?
- Backend Endpoints (15%): All endpoints working? CORS?
- Upload Flow (15%): Screenshot import chain complete?
- Build (10%): TypeScript clean? Static export works? API URL baked in?
- Deployed Site (15%): Live site serves optimizer page? Backend reachable?

Be STRICT. The optimizer page MUST load and be functional.`,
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
      task: `Fix ALL issues found in iteration ${args.iteration} of the FPL Picker optimizer page.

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
