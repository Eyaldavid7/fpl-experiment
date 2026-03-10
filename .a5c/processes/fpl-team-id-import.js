/**
 * @process fpl-team-id-import
 * @description Add FPL Team ID import: enter team ID -> auto-fetch squad from FPL API -> auto-refresh on load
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

  // PHASE 1: BACKEND - Add team ID import endpoint
  const backend = await ctx.task(addBackendEndpointTask, { projectName });

  // PHASE 2: FRONTEND - Add team ID input UI and API integration
  const frontend = await ctx.task(addFrontendUITask, { projectName, backend });

  // PHASE 3: AUTO-REFRESH - Store team ID and auto-load on page visit
  const autoRefresh = await ctx.task(addAutoRefreshTask, { projectName });

  // PHASE 4: REBUILD AND REDEPLOY (backend + frontend)
  const deploy = await ctx.task(redeployAllTask, { projectName });

  // PHASE 5: QUALITY CONVERGENCE
  let iteration = 0;
  let converged = false;
  let lastQuality = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    const [
      backendCheck,
      frontendCheck,
      autoRefreshCheck,
      e2eCheck,
      buildCheck
    ] = await ctx.parallel.all([
      () => ctx.task(backendEndpointCheckTask, { iteration, projectName }),
      () => ctx.task(frontendUICheckTask, { iteration, projectName }),
      () => ctx.task(autoRefreshCheckTask, { iteration, projectName }),
      () => ctx.task(e2eFlowCheckTask, { iteration, projectName }),
      () => ctx.task(buildCheckTask, { iteration, projectName })
    ]);

    const qualityScore = await ctx.task(qualityScoringTask, {
      iteration, projectName, targetQuality,
      backendCheck, frontendCheck, autoRefreshCheck, e2eCheck, buildCheck
    });

    lastQuality = qualityScore;
    if (qualityScore.overallScore >= targetQuality) {
      converged = true;
    } else {
      await ctx.task(fixIterationIssuesTask, { iteration, projectName, qualityScore });
      await ctx.task(redeployAllTask, { projectName });
    }
  }

  // PHASE 6: FINAL REVIEW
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

// ===================== TASK DEFINITIONS =====================

export const addBackendEndpointTask = defineTask('add-backend-endpoint', (args, taskCtx) => ({
  kind: 'agent', title: 'Add backend team ID import endpoint',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python/FastAPI backend engineer',
      task: `Add a new FPL Team ID import endpoint to the backend at /Users/eyaldavid/fpl picker/backend.

CONTEXT: The FPL API provides these endpoints (already implemented in fpl_client.py):
- get_entry(entry_id) -> /entry/{id}/ (team/manager info)
- get_entry_picks(entry_id, gameweek) -> /entry/{id}/event/{gw}/picks/ (15 player picks)
- get_current_gameweek() -> current GW number

The picks response has:
- picks[].element = player_id
- picks[].position = 1-15 (1-11 starting, 12-15 bench)
- picks[].multiplier (0=bench, 1=normal, 2=captain, 3=triple captain)
- picks[].is_captain, picks[].is_vice_captain

IMPLEMENTATION:

1. Read the existing squad_import.py endpoint for reference:
   /Users/eyaldavid/fpl picker/backend/app/api/endpoints/squad_import.py

2. Read the existing schemas:
   /Users/eyaldavid/fpl picker/backend/app/api/schemas/squad_import.py

3. Read the FPL client:
   /Users/eyaldavid/fpl picker/backend/app/data/fpl_client.py

4. Read models.py for Position mapping:
   /Users/eyaldavid/fpl picker/backend/app/data/models.py

5. Add new schemas in squad_import.py:
   - TeamIdImportRequest: { team_id: int }
   - TeamIdImportResult: {
       team_name: str, manager_name: str, gameweek: int,
       players: list[MatchedPlayer],  # reuse existing type
       starting_xi: list[int],  # player_ids of starting 11
       bench: list[int],  # player_ids of bench
       captain_id: int | None, vice_captain_id: int | None,
       overall_points: int, overall_rank: int,
       bank: float, team_value: float
     }

6. Add new endpoint in squad_import.py:
   POST /api/squad-import/team-id
   - Accepts TeamIdImportRequest
   - Calls fpl_client.get_entry(team_id) for team info
   - Calls fpl_client.get_current_gameweek() for current GW
   - Calls fpl_client.get_entry_picks(team_id, current_gw) for picks
   - For each pick, look up the player in bootstrap data to get web_name, position, team
   - Map element_type to Position using POSITION_MAP
   - Return TeamIdImportResult with all data
   - Handle errors: invalid team ID, FPL API down, etc.

7. Read /Users/eyaldavid/fpl picker/backend/app/api/endpoints/__init__.py and
   /Users/eyaldavid/fpl picker/backend/app/main.py to understand routing

8. Verify: cd "/Users/eyaldavid/fpl picker/backend" && python -c "from app.main import app; print('Import OK')"

Actually write the code. Return JSON with filesChanged, summary, newEndpoint.`,
      context: { projectName: args.projectName },
      instructions: ['Read existing code first', 'Write clean Python', 'Follow existing patterns', 'Return JSON'],
      outputFormat: 'JSON with filesChanged, summary, newEndpoint'
    },
    outputSchema: { type: 'object', required: ['filesChanged', 'summary'], properties: { filesChanged: { type: 'array' }, summary: { type: 'string' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['implement', 'backend']
}));

export const addFrontendUITask = defineTask('add-frontend-ui', (args, taskCtx) => ({
  kind: 'agent', title: 'Add team ID input UI and API integration',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/Next.js frontend engineer',
      task: `Add Team ID import UI to the FPL Picker optimizer page at /Users/eyaldavid/fpl picker/frontend.

CONTEXT: A new backend endpoint POST /api/squad-import/team-id accepts { team_id: number } and returns team data with players, captain info, etc.

IMPLEMENTATION:

1. Read the current optimizer page:
   /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx

2. Read the API client:
   /Users/eyaldavid/fpl picker/frontend/src/lib/api-client.ts

3. Read the hooks:
   /Users/eyaldavid/fpl picker/frontend/src/hooks/useApi.ts

4. Read the types:
   /Users/eyaldavid/fpl picker/frontend/src/types/index.ts

5. Add to api-client.ts:
   importTeamById: (teamId: number) =>
     apiClient.post<TeamIdImportResult>("/squad-import/team-id", { team_id: teamId })
       .then(r => r.data),

6. Add type to types/index.ts:
   export interface TeamIdImportResult {
     team_name: string;
     manager_name: string;
     gameweek: number;
     players: MatchedPlayer[];
     starting_xi: number[];
     bench: number[];
     captain_id: number | null;
     vice_captain_id: number | null;
     overall_points: number;
     overall_rank: number;
     bank: number;
     team_value: number;
   }

7. Add hook to useApi.ts:
   export function useTeamIdImport() {
     return useMutation({ mutationFn: (teamId: number) => api.importTeamById(teamId) });
   }

8. Update optimizer/page.tsx:
   - Add a Team ID input section ABOVE the screenshot import section
   - Design: text input for team ID + "Import Team" button
   - Show team info after import (team name, manager, GW, overall rank, bank)
   - Show the imported squad with players, captain marked
   - When imported, set importedPlayerIds with the player IDs
   - Keep the screenshot import as an alternative method below
   - Show both methods in a tabbed or stacked layout

9. Run TypeScript check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Actually write the code. Return JSON with filesChanged, summary.`,
      context: { projectName: args.projectName },
      instructions: ['Read existing code', 'Follow existing UI patterns', 'Keep screenshot import', 'Return JSON'],
      outputFormat: 'JSON with filesChanged, summary'
    },
    outputSchema: { type: 'object', required: ['filesChanged', 'summary'], properties: { filesChanged: { type: 'array' }, summary: { type: 'string' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['implement', 'frontend']
}));

export const addAutoRefreshTask = defineTask('add-auto-refresh', (args, taskCtx) => ({
  kind: 'agent', title: 'Add auto-refresh: store team ID and auto-load on page visit',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend engineer',
      task: `Add auto-refresh functionality to the FPL Picker optimizer page at /Users/eyaldavid/fpl picker/frontend.

REQUIREMENT: When a user imports their team by ID, store the team ID so next time they visit the optimizer page, it automatically fetches the latest squad data.

IMPLEMENTATION:

1. Read the optimizer page: /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx

2. Use localStorage to persist the team ID:
   - When team ID import succeeds, save: localStorage.setItem('fpl-team-id', teamId.toString())
   - On page load, check: const savedTeamId = localStorage.getItem('fpl-team-id')
   - If a saved team ID exists, auto-trigger the import on mount

3. Add a useEffect that runs on mount:
   useEffect(() => {
     const savedTeamId = localStorage.getItem('fpl-team-id');
     if (savedTeamId) {
       setTeamId(savedTeamId);
       teamIdImport.mutate(parseInt(savedTeamId));
     }
   }, []);

4. Pre-fill the team ID input field with the saved value

5. Add a "Clear saved team" or "Forget team" button/link so users can disconnect

6. When importing a different team ID, update localStorage

7. Show a small indicator when auto-loading (e.g. "Auto-loading your team...")

8. Run TypeScript check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Actually edit the files. Return JSON with filesChanged, summary.`,
      context: { projectName: args.projectName },
      instructions: ['Edit existing files', 'Use localStorage', 'Return JSON'],
      outputFormat: 'JSON with filesChanged, summary'
    },
    outputSchema: { type: 'object', required: ['filesChanged', 'summary'], properties: { filesChanged: { type: 'array' }, summary: { type: 'string' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['implement', 'auto-refresh']
}));

export const redeployAllTask = defineTask('redeploy-all', (args, taskCtx) => ({
  kind: 'agent', title: 'Rebuild and redeploy backend + frontend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Rebuild and redeploy the FPL Picker app at /Users/eyaldavid/fpl picker.

STEPS:

1. Backend - Redeploy to Cloud Run:
   cd "/Users/eyaldavid/fpl picker" && gcloud run deploy fpl-picker-backend \
     --source backend \
     --project finance-categorizer-fbbb1 \
     --region us-east1 \
     --allow-unauthenticated \
     --set-env-vars "FPL_GEMINI_API_KEY=AIzaSyDI1NOS1VwT0xS9S-MiYYqPRuovFhhZXG8" \
     --quiet

2. Verify backend: curl -s 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/health'

3. Frontend - Rebuild with production URL:
   cd "/Users/eyaldavid/fpl picker/frontend" && NEXT_PUBLIC_API_URL=https://fpl-picker-backend-567427318686.us-east1.run.app/api npm run build

4. Deploy frontend:
   cd "/Users/eyaldavid/fpl picker" && firebase deploy --only hosting

5. Verify: curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer'

Return JSON with: backendDeployed (boolean), frontendDeployed (boolean), errors (array)`,
      context: { projectName: args.projectName },
      instructions: ['Deploy backend first, then frontend', 'Return JSON'],
      outputFormat: 'JSON with backendDeployed, frontendDeployed, errors'
    },
    outputSchema: { type: 'object', required: ['backendDeployed', 'frontendDeployed'], properties: { backendDeployed: { type: 'boolean' }, frontendDeployed: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['deploy']
}));

// ===================== QUALITY CHECK TASKS =====================

export const backendEndpointCheckTask = defineTask('backend-endpoint-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Backend team-id endpoint check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'API tester',
      task: `Test the FPL Team ID import endpoint on the deployed backend.

1. Test with a real FPL team ID (e.g. 1 or 123456 or any valid one):
   curl -s -X POST -H "Content-Type: application/json" -d '{"team_id": 1}' 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/team-id'

2. Verify response has: team_name, manager_name, gameweek, players (15), starting_xi (11 IDs), bench (4 IDs), captain_id, vice_captain_id

3. Test error handling - invalid team ID:
   curl -s -X POST -H "Content-Type: application/json" -d '{"team_id": 999999999}' 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/team-id'

4. Test CORS: curl -s -X OPTIONS -H "Origin: https://fpl-picker-app.web.app" -H "Access-Control-Request-Method: POST" -I 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/team-id'

5. Read /Users/eyaldavid/fpl picker/backend/app/api/endpoints/squad_import.py to verify code quality

Return JSON: passed (boolean), checks (array), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Test deployed endpoint', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'backend', `iteration-${args.iteration}`]
}));

export const frontendUICheckTask = defineTask('frontend-ui-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Frontend team ID UI check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Verify the Team ID import UI in the FPL Picker optimizer page at /Users/eyaldavid/fpl picker.

1. Read frontend/src/app/optimizer/page.tsx - verify team ID input section exists
2. Read frontend/src/lib/api-client.ts - verify importTeamById method
3. Read frontend/src/hooks/useApi.ts - verify useTeamIdImport hook
4. Read frontend/src/types/index.ts - verify TeamIdImportResult type
5. Check UI has: text input for team ID, import button, loading state, error state
6. Check team info display: team name, manager, GW, rank, bank
7. Check player list display: all 15 players with positions, captain marked
8. Verify screenshot import still exists as alternative
9. Run TypeScript: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit

Return JSON: passed (boolean), sections (array), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Read all files', 'Check every section', 'Return JSON'],
      outputFormat: 'JSON with passed, sections, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'frontend', `iteration-${args.iteration}`]
}));

export const autoRefreshCheckTask = defineTask('auto-refresh-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Auto-refresh functionality check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA tester',
      task: `Verify auto-refresh functionality in /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx.

1. Check localStorage is used to save team ID after successful import
2. Check useEffect on mount reads saved team ID and auto-triggers import
3. Check team ID input is pre-filled with saved value
4. Check there's a way to clear/forget the saved team ID
5. Check auto-loading indicator is shown during refresh
6. Verify the auto-refresh triggers on every page visit (not just first time)

Return JSON: passed (boolean), checks (array), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Read optimizer page', 'Verify all auto-refresh logic', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'auto-refresh', `iteration-${args.iteration}`]
}));

export const e2eFlowCheckTask = defineTask('e2e-flow-check', (args, taskCtx) => ({
  kind: 'agent', title: 'End-to-end flow check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration tester',
      task: `Test the end-to-end team ID import flow for the FPL Picker app.

1. Call the backend directly with a real team ID:
   curl -s -X POST -H "Content-Type: application/json" -d '{"team_id": 1}' 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/team-id' | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'Team: {d.get(\"team_name\",\"?\")}, Players: {len(d.get(\"players\",[]))}, Captain: {d.get(\"captain_id\",\"?\")}')"

2. Verify the frontend has the team ID import code:
   grep -c "team-id\|teamId\|team_id" "/Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx"

3. Verify the deployed site has the new code:
   curl -s 'https://fpl-picker-app.web.app/optimizer' | grep -c "team.*id\|Team ID\|team-id"

4. Test CORS for the new endpoint from the frontend domain:
   curl -s -H "Origin: https://fpl-picker-app.web.app" -H "Content-Type: application/json" -X POST -d '{"team_id":1}' 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/squad-import/team-id' | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'CORS OK, team: {d.get(\"team_name\",\"error\")}')"

Return JSON: passed (boolean), checks (array), issues (array)`,
      context: { iteration: args.iteration },
      instructions: ['Test live endpoints', 'Return JSON'],
      outputFormat: 'JSON with passed, checks, issues'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'e2e', `iteration-${args.iteration}`]
}));

export const buildCheckTask = defineTask('build-check', (args, taskCtx) => ({
  kind: 'agent', title: 'Build check',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Build engineer',
      task: `Verify the FPL Picker builds correctly.

1. TypeScript: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1; echo "EXIT:$?"
2. Backend import: cd "/Users/eyaldavid/fpl picker/backend" && python -c "from app.main import app; print('OK')" 2>&1
3. Build output: ls "/Users/eyaldavid/fpl picker/frontend/out/"

Return JSON: passed (boolean), tsErrors (number), backendImportOk (boolean), buildExists (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Run checks', 'Return JSON'],
      outputFormat: 'JSON with passed, tsErrors, backendImportOk, buildExists'
    },
    outputSchema: { type: 'object', required: ['passed'], properties: { passed: { type: 'boolean' } } }
  },
  io: { inputJsonPath: `tasks/${taskCtx.effectId}/input.json`, outputJsonPath: `tasks/${taskCtx.effectId}/result.json` },
  labels: ['quality', 'build', `iteration-${args.iteration}`]
}));

export const qualityScoringTask = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent', title: `Quality scoring (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA lead',
      task: `Score quality of the FPL Team ID import feature.

Results from iteration ${args.iteration}:
- Backend endpoint: ${JSON.stringify(args.backendCheck)}
- Frontend UI: ${JSON.stringify(args.frontendCheck)}
- Auto-refresh: ${JSON.stringify(args.autoRefreshCheck)}
- E2E flow: ${JSON.stringify(args.e2eCheck)}
- Build: ${JSON.stringify(args.buildCheck)}

Target: ${args.targetQuality}

Score 0-100:
- Backend endpoint (25%): Returns correct data? Error handling? CORS?
- Frontend UI (25%): Team ID input? Loading/error states? Player display?
- Auto-refresh (20%): localStorage persistence? Auto-load on visit? Clear option?
- E2E flow (15%): Full flow works deployed? CORS OK?
- Build (15%): TypeScript clean? Backend imports? Build exists?`,
      context: { iteration: args.iteration, targetQuality: args.targetQuality },
      instructions: ['Score each dimension', 'Be strict'],
      outputFormat: 'JSON with overallScore, scores, summary, criticalIssues, recommendations'
    },
    outputSchema: { type: 'object', required: ['overallScore', 'summary'], properties: { overallScore: { type: 'number' } } }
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
      task: `Fix ALL issues found in iteration ${args.iteration} of the FPL Team ID import feature.

Quality result: ${JSON.stringify(args.qualityScore)}

The app is at /Users/eyaldavid/fpl picker. Actually edit files and fix every issue.
Then verify:
- cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit
- cd "/Users/eyaldavid/fpl picker/backend" && python -c "from app.main import app; print('OK')"

Return JSON: fixesApplied (array), verified (boolean)`,
      context: { iteration: args.iteration },
      instructions: ['Fix all issues', 'Verify'],
      outputFormat: 'JSON with fixesApplied, verified'
    },
    outputSchema: { type: 'object', required: ['fixesApplied'], properties: { fixesApplied: { type: 'array' } } }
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
