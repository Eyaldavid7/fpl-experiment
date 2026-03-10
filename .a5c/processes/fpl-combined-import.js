/**
 * @process fpl-combined-import
 * @description Add "Update with Screenshot" button after team ID import,
 *   allowing users to override/correct players with a photo upload.
 * @inputs { targetQuality: number }
 * @outputs { success: boolean }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

const PROJECT = '/Users/eyaldavid/fpl picker';

// =====================================================================
// Phase 1 — Implement Frontend Combined Flow
// =====================================================================

const implementCombinedFlow = defineTask('implement-combined-flow', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Add Update with Screenshot after team ID import',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/TypeScript frontend developer',
      task: `Add a combined import flow to the FPL Picker optimizer page. After importing a team by ID, show an "Update with Screenshot" button that lets users upload a photo to correct/override specific players.

CURRENT STATE:
- The optimizer page (${PROJECT}/frontend/src/app/optimizer/page.tsx) has two SEPARATE import sections:
  1. "Import Your Squad by Team ID" — fetches team from FPL API
  2. "Or Upload Screenshot" — uses Gemini Vision OCR to extract players from a photo
- Both work independently but the user wants them to work together as a flow

DESIRED FLOW:
1. User imports by team ID → squad loads with all data (formation, captain, bank, etc.)
2. After import, an "Update with Screenshot" button appears in the imported team section
3. User clicks it → can upload a photo of their CURRENT team from the FPL app
4. Screenshot OCR extracts player names → matches to FPL players
5. For each matched player from the screenshot that's NOT in the current imported squad:
   - Swap it in, replacing the closest-position player that's NOT in the screenshot results
6. The updated squad replaces the displayed team

IMPLEMENTATION:

Read the optimizer page first: ${PROJECT}/frontend/src/app/optimizer/page.tsx
Also read the hooks: ${PROJECT}/frontend/src/hooks/useApi.ts (for useScreenshotImport, useTeamIdImport)

The changes should be:

1. After a successful team ID import (when the imported team is displayed), add an "Update with Screenshot" button/section. Style it like the existing screenshot upload but smaller — a button with camera icon that says "Update with Screenshot".

2. When the user uploads a photo via this button:
   - Use the existing useScreenshotImport hook to send the image
   - When results come back, merge with the current squad:
     a. Get the set of player IDs from the screenshot matches (confidence > 0.5)
     b. Get the set of player IDs from the current imported squad
     c. Find players in the screenshot that are NOT in the current squad (new players from transfers)
     d. Find players in the current squad that are NOT in the screenshot (transferred-out players)
     e. For each new player, replace the transferred-out player in the same position
     f. Update the squad state with the merged result
   - Show a toast/message like "Squad updated: X players replaced"

3. Place this button in the imported team display area — near the team header or as a small action button.

IMPORTANT:
- Keep the existing standalone screenshot import section as-is (don't remove it)
- The "Update with Screenshot" feature is an ADDITIONAL option that only appears after a team ID import
- Keep it simple — don't over-engineer the merge logic
- The screenshot import response has: { players: MatchedPlayer[], extracted_count, matched_count }
- Each MatchedPlayer has: player_id, web_name, position, confidence

After implementing:
1. cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
2. cd "${PROJECT}/frontend" && npm run build 2>&1

Return JSON: {
  filesModified: string[],
  typeCheckPass: boolean,
  buildPass: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read existing files first',
        'Keep changes minimal and focused',
        'Reuse existing hooks and components',
        'Run tsc and build after changes',
        'Actually edit files'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success', 'typeCheckPass', 'buildPass'],
      properties: {
        success: { type: 'boolean' },
        typeCheckPass: { type: 'boolean' },
        buildPass: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'implementation']
}));

// =====================================================================
// Phase 2 — Verify + Deploy
// =====================================================================

const verifyAndDeploy = defineTask('verify-and-deploy', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify build and deploy frontend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Verify the FPL Picker frontend builds correctly, then deploy.

1. Verify:
   cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
   cd "${PROJECT}/frontend" && npm run build 2>&1

2. If build passes, deploy:
   cd "${PROJECT}" && firebase deploy --only hosting 2>&1

3. Verify deployment:
   curl -s -o /dev/null -w "HTTP %{http_code}" https://fpl-picker-app.web.app/optimizer

Return JSON: {
  typeCheckPass: boolean,
  buildPass: boolean,
  deployed: boolean,
  frontendStatus: number,
  error: string | null
}`,
      context: {},
      instructions: ['Verify build', 'Deploy to Firebase', 'Check deployment'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['deployed', 'buildPass'],
      properties: {
        deployed: { type: 'boolean' },
        buildPass: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deploy', 'frontend']
}));

// =====================================================================
// Process
// =====================================================================

export async function process(inputs, ctx) {
  const implementResult = await ctx.task(implementCombinedFlow, {});

  await ctx.breakpoint({
    question: `Combined import flow implemented. Build: ${implementResult?.buildPass ? 'PASS' : 'FAIL'}. Deploy to production?`,
    title: 'Combined Import Ready',
    context: { implementResult }
  });

  const deployResult = await ctx.task(verifyAndDeploy, {});

  return {
    success: deployResult?.deployed && deployResult?.buildPass,
    implementResult,
    deployResult
  };
}
