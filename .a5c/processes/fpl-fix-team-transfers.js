/**
 * @process fpl-fix-team-transfers
 * @description Fix team import to reflect mid-week transfers by applying pending
 *   transfers to the picks from the last gameweek.
 * @inputs { targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

const PROJECT = '/Users/eyaldavid/fpl picker';
const API = 'https://fpl-picker-backend-567427318686.us-east1.run.app/api';

// =====================================================================
// Phase 1 — Implement the Fix
// =====================================================================

const implementFix = defineTask('implement-fix', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Apply pending transfers to team import picks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python/FastAPI backend developer',
      task: `Fix the FPL team import endpoint so that mid-week transfers are reflected in the imported squad.

PROBLEM:
The /api/squad-import/team-id endpoint currently fetches picks from /entry/{id}/event/{gw}/picks/
which shows the team at the LAST gameweek deadline. If the user makes transfers after the deadline
(before the next one), those transfers are NOT reflected in the imported team.

The code already fetches pending transfers at lines 322-330 in squad_import.py but ONLY adjusts the bank —
it does NOT swap the actual players in the squad.

FIX:
File: ${PROJECT}/backend/app/api/endpoints/squad_import.py

The /entry/{id}/transfers/ endpoint returns transfer objects with these fields:
- element_in: player ID of the incoming player
- element_out: player ID of the outgoing player
- event: the gameweek the transfer applies to (if event > current_gw, it's a pending transfer)
- element_in_cost: cost of incoming player
- element_out_cost: cost of outgoing player

WHAT TO CHANGE:

1. Move the transfers fetch BEFORE the "Process picks" section (currently at line 260).
   Fetch transfers right after getting the picks_data (around line 241).

2. After fetching transfers, apply pending player swaps to the picks array:
   - Get the picks list from picks_data
   - For each transfer where event > current_gw (pending transfer):
     - Find the pick entry where element == element_out
     - Replace that pick's element with element_in
   - This gives us the current squad composition with transfers applied

3. Keep the existing bank adjustment logic but move it to the same block.

Here's the approach in pseudocode:

\`\`\`python
# After fetching picks_data (line 241) and before "Process picks" (line 260):

# Apply pending transfers to picks
try:
    transfers = await client.get_entry_transfers(request.team_id)
    pending_transfers = [t for t in transfers if t.get("event", 0) > current_gw]

    if pending_transfers:
        picks_list = picks_data.get("picks", [])
        for transfer in pending_transfers:
            element_out = transfer.get("element_out")
            element_in = transfer.get("element_in")
            if element_out and element_in:
                for pick in picks_list:
                    if pick["element"] == element_out:
                        pick["element"] = element_in
                        # Reset captain/vice-captain if the transferred-out player was captain
                        # (FPL auto-assigns, but we can't know who — leave it for now)
                        break

        # Also adjust bank for pending transfers
        entry_history = picks_data.get("entry_history", {})
        # bank adjustment happens later, but we need to track it
        for t in pending_transfers:
            # bank adjustment is done when bank is computed
            pass
except (httpx.HTTPStatusError, httpx.RequestError) as exc:
    logger.warning("Could not fetch transfers for team %s: %s", request.team_id, exc)
    # Non-critical: fall back to deadline picks
\`\`\`

4. Remove the old transfer bank adjustment block at lines 322-330 since we're handling it in the new block.
   Instead, compute bank adjustment in the same new block above.

5. Add a log message when pending transfers are applied so we can verify.

IMPORTANT:
- Read the full file first
- The fix should be minimal — just apply pending transfers to the picks array before processing
- Make sure the captain/vice-captain handling still works if the transferred-out player was captain
- Keep error handling: if transfers fetch fails, fall back to the original picks (deadline state)

After implementing:
1. cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short 2>&1
2. Verify the fix makes sense by reading the modified file

Return JSON: {
  filesModified: string[],
  changeDescription: string,
  testsPass: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read the full squad_import.py file first',
        'Apply minimal changes — only add transfer application logic',
        'Keep all existing error handling patterns',
        'Run tests after changes',
        'Actually edit the file'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success', 'testsPass'],
      properties: {
        success: { type: 'boolean' },
        testsPass: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'fix']
}));

// =====================================================================
// Phase 2 — Verify + Test
// =====================================================================

const verifyAndTest = defineTask('verify-and-test', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify fix and run tests',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Verify the team import transfer fix in the FPL Picker app.

1. Run full backend test suite:
   cd "${PROJECT}/backend" && python3 -m pytest tests/ -v --tb=short 2>&1

2. Read the modified file and verify the logic:
   cat "${PROJECT}/backend/app/api/endpoints/squad_import.py"

   Check that:
   - Pending transfers are fetched before processing picks
   - element_out is swapped for element_in in the picks array
   - Bank is still adjusted correctly
   - Error handling wraps the transfer logic
   - Captain/vice-captain flags are handled if transferred player was captain

3. Test the live endpoint (if backend is running):
   curl -s -X POST ${API}/squad-import/team-id -H "Content-Type: application/json" -d '{"team_id":11599575}' | python3 -m json.tool 2>&1

   Check that the response has 15 players with valid IDs.

4. If any tests fail, fix them and re-run.

Return JSON: {
  testsTotal: number,
  testsPassed: number,
  allPassed: boolean,
  codeReviewPassed: boolean,
  liveTestResult: string,
  fixesApplied: [{ issue: string, fix: string }]
}`,
      context: {},
      instructions: ['Run full test suite', 'Review the code changes', 'Test live endpoint if possible'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['allPassed', 'codeReviewPassed'],
      properties: {
        allPassed: { type: 'boolean' },
        codeReviewPassed: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'testing']
}));

// =====================================================================
// Phase 3 — Deploy + Verify Production
// =====================================================================

const deployAndVerify = defineTask('deploy-and-verify', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deploy backend and verify in production',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Deploy the FPL Picker backend with the transfer fix to production and verify.

1. Deploy backend:
   cd "${PROJECT}" && gcloud run deploy fpl-picker-backend \\
     --source backend \\
     --project finance-categorizer-fbbb1 \\
     --region us-east1 \\
     --allow-unauthenticated \\
     --set-env-vars "FPL_GEMINI_API_KEY=$(cat backend/.env | grep FPL_GEMINI_API_KEY | cut -d= -f2)" \\
     --quiet 2>&1

2. Wait for deployment, then verify:
   curl -s ${API}/health | python3 -m json.tool

3. Test team import:
   curl -s -X POST ${API}/squad-import/team-id \\
     -H "Content-Type: application/json" \\
     -d '{"team_id":11599575}' | python3 -m json.tool

   Verify: 15 players, bank > 0, team_value > 0

Return JSON: {
  deployed: boolean,
  healthCheck: boolean,
  teamImportWorks: boolean,
  playerCount: number,
  error: string | null
}`,
      context: {},
      instructions: ['Deploy to Cloud Run', 'Verify health', 'Test team import endpoint'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['deployed', 'teamImportWorks'],
      properties: {
        deployed: { type: 'boolean' },
        teamImportWorks: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deploy', 'production']
}));

// =====================================================================
// Process Orchestration
// =====================================================================

export async function process(inputs, ctx) {
  const { targetQuality = 90, maxIterations = 2 } = inputs;

  // Phase 1: Implement the fix
  const fixResult = await ctx.task(implementFix, {});

  // Phase 2: Verify and test
  const verifyResult = await ctx.task(verifyAndTest, {});

  // Breakpoint: Review before deploy
  await ctx.breakpoint({
    question: `Fix implemented and verified. Tests: ${verifyResult?.allPassed ? 'ALL PASS' : 'SOME FAIL'}. Code review: ${verifyResult?.codeReviewPassed ? 'PASS' : 'FAIL'}. Deploy to production?`,
    title: 'Ready to Deploy Transfer Fix',
    context: { fixResult, verifyResult }
  });

  // Phase 3: Deploy
  const deployResult = await ctx.task(deployAndVerify, {});

  return {
    success: deployResult?.deployed && deployResult?.teamImportWorks,
    fixResult,
    verifyResult,
    deployResult
  };
}
