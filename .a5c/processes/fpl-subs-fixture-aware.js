/**
 * @process fpl-subs-fixture-aware
 * @description Add fixture awareness (next opponent + FDR) to substitute suggestions
 * @inputs { projectName: string, targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

// ---------- Task Definitions ----------

const backendImplementation = defineTask('backend-impl', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Add fixture data to substitute suggestions backend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior Python backend developer',
      task: `Modify the FPL substitute suggestions endpoint to incorporate next-opponent fixture difficulty.

CURRENT STATE:
- File: /Users/eyaldavid/fpl picker/backend/app/api/endpoints/suggestions.py
- The suggest_substitutes() endpoint (POST /substitutes) uses _predicted_score() which blends form (65%) + PPG (35%)
- It does NOT consider fixture difficulty at all
- The FPL client already has get_fixtures(), get_typed_fixtures(), get_teams_map() methods
- The Fixture model has team_h_difficulty and team_a_difficulty (FDR 1-5)

CHANGES NEEDED:

1. In suggestions.py, modify suggest_substitutes() to:
   a. Fetch next gameweek fixtures using client.get_typed_fixtures() and client.get_current_gameweek()
   b. Build a lookup: team_id -> {opponent_name, opponent_short_name, is_home, fdr}
   c. Apply an FDR multiplier to the predicted score: easy fixtures (FDR 1-2) boost score, hard fixtures (FDR 4-5) reduce it
   d. Suggested multiplier: fdr_multiplier = {1: 1.15, 2: 1.08, 3: 1.0, 4: 0.92, 5: 0.85}
   e. Final score = _predicted_score(player) * fdr_multiplier

2. In schemas/suggestions.py, add to SubstituteSuggestion:
   - bench_next_opponent: str | None  (e.g. "Arsenal (A)")
   - bench_fdr: int | None  (1-5)
   - starter_next_opponent: str | None
   - starter_fdr: int | None

3. Update the reason text to mention fixture difficulty when relevant (e.g. "Player X has an easier fixture (FDR 2 vs FDR 4)")

4. Make sure to handle edge cases: players with no upcoming fixture (bye week, etc.)

IMPORTANT:
- Read the FULL current files before making changes
- Do NOT break existing functionality
- Keep the existing _predicted_score function but add a new _fixture_adjusted_score function
- Use client.get_teams_map() to resolve team names
- Actually write the code changes to the files, do not just describe them
- Return a JSON summary of changes made`,
      context: {
        projectPath: args.projectPath,
        targetQuality: args.targetQuality
      },
      instructions: [
        'Read the current suggestions.py and schemas/suggestions.py files completely',
        'Implement the fixture-aware scoring changes',
        'Write all changes to the actual files',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, changesDescription, newFields'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'implementation']
}));

const frontendImplementation = defineTask('frontend-impl', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Update frontend to show fixture data in substitution cards',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/TypeScript frontend developer',
      task: `Update the FPL Picker frontend to display next-opponent fixture difficulty in substitution suggestion cards.

CURRENT STATE:
- TeamSuggestions.tsx at /Users/eyaldavid/fpl picker/frontend/src/components/TeamSuggestions.tsx
- SubstitutionCard shows: position badge, player name, predicted points, point gain, reason
- Types at /Users/eyaldavid/fpl picker/frontend/src/types/index.ts
- FDRBadge component already exists at /Users/eyaldavid/fpl picker/frontend/src/components/FDRBadge.tsx

CHANGES NEEDED:

1. In types/index.ts, add to SubstituteSuggestion interface:
   - bench_next_opponent: string | null
   - bench_fdr: number | null
   - starter_next_opponent: string | null
   - starter_fdr: number | null

2. In TeamSuggestions.tsx, update SubstitutionCard to:
   - Import and use the FDRBadge component
   - Show next opponent + FDR badge below each player's name (for both bench and starter)
   - Use compact FDRBadge style
   - Show opponent as "vs ARS (H)" or "vs ARS (A)" format

3. The FDRBadge component accepts: { difficulty, opponentShortName, isHome, compact? }
   - Parse the opponent string to extract short name and home/away
   - Or display inline if the data format doesn't match FDRBadge props

IMPORTANT:
- Read the FULL current files before making changes
- Keep existing styling consistent
- Do NOT break existing functionality
- Actually write the code changes, do not just describe them
- Return JSON summary`,
      context: {
        projectPath: args.projectPath
      },
      instructions: [
        'Read TeamSuggestions.tsx, types/index.ts, and FDRBadge.tsx',
        'Implement the fixture display changes',
        'Write all changes to files',
        'Return JSON summary'
      ],
      outputFormat: 'JSON with fields: filesModified, changesDescription'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified'],
      properties: { filesModified: { type: 'array' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'implementation']
}));

const deployBackendTask = defineTask('deploy-backend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deploy backend to Cloud Run',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Deploy the FPL Picker backend to Google Cloud Run.

Run this command:
cd "/Users/eyaldavid/fpl picker" && gcloud run deploy fpl-picker-backend --source backend --project finance-categorizer-fbbb1 --region us-east1 --allow-unauthenticated --set-env-vars "FPL_GEMINI_API_KEY=AIzaSyDI1NOS1VwT0xS9S-MiYYqPRuovFhhZXG8" --quiet

Then verify the deployment by testing:
curl -s -X POST 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/suggestions/substitutes' -H 'Content-Type: application/json' -d '{"squad_player_ids": [291,328,357,285,352,6,283,355,370,233,351,399,296,130,372], "formation": "4-4-2"}'

Check that the response includes the new fields (bench_next_opponent, bench_fdr, starter_next_opponent, starter_fdr).

Return JSON: { deployed: true/false, revision: "...", newFieldsPresent: true/false }`,
      context: {},
      instructions: ['Deploy', 'Verify new fields in response'],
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
  labels: ['deploy', 'backend']
}));

const deployFrontendTask = defineTask('deploy-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build and deploy frontend to Firebase',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Build and deploy the FPL Picker frontend to Firebase Hosting.

Step 1 - Build:
cd "/Users/eyaldavid/fpl picker/frontend" && NEXT_PUBLIC_API_URL=https://fpl-picker-backend-567427318686.us-east1.run.app/api npm run build

Step 2 - Deploy:
cd "/Users/eyaldavid/fpl picker" && firebase deploy --only hosting

Step 3 - Verify:
curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer'

Return JSON: { built: true/false, deployed: true/false, httpStatus: 200 }`,
      context: {},
      instructions: ['Build with production API URL', 'Deploy to Firebase', 'Verify'],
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

const backendQualityCheck = defineTask('backend-quality-check', (args, taskCtx) => ({
  kind: 'agent',
  title: `Backend quality check (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Backend QA engineer',
      task: `Verify the fixture-aware substitute suggestions backend.

Tests to run:
1. Call the deployed API with a real squad:
   curl -s -X POST 'https://fpl-picker-backend-567427318686.us-east1.run.app/api/suggestions/substitutes' -H 'Content-Type: application/json' -d '{"squad_player_ids": [291,328,357,285,352,6,283,355,370,233,351,399,296,130,372], "formation": "4-4-2"}'

2. Check response has new fields: bench_next_opponent, bench_fdr, starter_next_opponent, starter_fdr
3. Check FDR values are 1-5 or null
4. Check opponent strings are reasonable (e.g. "Arsenal (A)")
5. Check that the reason text mentions fixture difficulty
6. Read /Users/eyaldavid/fpl picker/backend/app/api/endpoints/suggestions.py and verify:
   - FDR multiplier is applied correctly
   - Edge cases handled (no fixture = no adjustment)
   - No syntax errors or import issues

Return JSON: { passed: true/false, checks: [...], issues: [...] }`,
      context: { iteration: args.iteration },
      instructions: ['Test deployed API', 'Verify code quality', 'Return structured results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality-check', `iteration-${args.iteration}`]
}));

const frontendQualityCheck = defineTask('frontend-quality-check', (args, taskCtx) => ({
  kind: 'agent',
  title: `Frontend quality check (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Verify the fixture-aware substitution cards in the frontend.

Checks:
1. Read /Users/eyaldavid/fpl picker/frontend/src/components/TeamSuggestions.tsx
   - SubstitutionCard renders opponent info for both bench and starter players
   - FDR badge or opponent text is displayed
   - Styling is consistent with existing design
2. Read /Users/eyaldavid/fpl picker/frontend/src/types/index.ts
   - SubstituteSuggestion has the 4 new fields (bench_next_opponent, bench_fdr, starter_next_opponent, starter_fdr)
3. Run TypeScript check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit
4. Verify the deployed site loads: curl -s -o /dev/null -w "%{http_code}" 'https://fpl-picker-app.web.app/optimizer'
5. Check the built output exists and includes the new component code

Return JSON: { passed: true/false, checks: [...], issues: [...] }`,
      context: { iteration: args.iteration },
      instructions: ['Check code', 'Run TypeScript', 'Verify deployment', 'Return results'],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: { passed: { type: 'boolean' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality-check', `iteration-${args.iteration}`]
}));

const qualityScoring = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Quality scoring (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA lead',
      task: `Score the quality of the fixture-aware substitute suggestions feature.

Results from iteration ${args.iteration}:
- Backend: ${JSON.stringify(args.backendResult)}
- Frontend: ${JSON.stringify(args.frontendResult)}

Target: ${args.targetQuality}

Score 0-100:
- Backend correctness (30%): FDR multiplier applied? New fields populated? Edge cases?
- Frontend display (25%): Opponent + FDR shown in cards? Consistent styling?
- Integration (20%): Backend fields reach frontend? Deployed and working?
- Code quality (15%): No TypeScript errors? Clean code? No regressions?
- UX (10%): Is the fixture info helpful and clear to users?`,
      context: {
        iteration: args.iteration,
        targetQuality: args.targetQuality
      },
      instructions: ['Score each dimension', 'Be strict'],
      outputFormat: 'JSON with overallScore, scores, summary, criticalIssues, recommendations'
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

const finalReviewTask = defineTask('final-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Final review',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer',
      task: `Final review. Converged: ${args.converged}. Quality: ${args.currentQuality}/${args.targetQuality}. Iterations: ${args.iterations}.\nLast result: ${JSON.stringify(args.lastQuality)}. Provide verdict.`,
      context: { ...args },
      instructions: ['Review', 'Verdict'],
      outputFormat: 'JSON with verdict, approved, confidence, strengths, concerns'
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

// ---------- Process ----------

export async function process(inputs, ctx) {
  const {
    targetQuality = 90,
    maxIterations = 3
  } = inputs;

  const projectPath = '/Users/eyaldavid/fpl picker';

  // Phase 1: Implementation (parallel backend + frontend)
  const [backendResult, frontendResult] = await ctx.parallel.all([
    () => ctx.task(backendImplementation, { projectPath, targetQuality }),
    () => ctx.task(frontendImplementation, { projectPath }),
  ]);

  // Phase 2: Deploy (sequential - backend first, then frontend)
  const deployBack = await ctx.task(deployBackendTask, {});
  const deployFront = await ctx.task(deployFrontendTask, {});

  // Phase 3: Quality convergence loop
  let iteration = 0;
  let converged = false;
  let lastQuality = null;

  while (iteration < maxIterations && !converged) {
    iteration++;

    // Parallel quality checks
    const [backendQA, frontendQA] = await ctx.parallel.all([
      () => ctx.task(backendQualityCheck, { iteration }),
      () => ctx.task(frontendQualityCheck, { iteration }),
    ]);

    // Score quality
    const scoring = await ctx.task(qualityScoring, {
      iteration,
      targetQuality,
      backendResult: backendQA,
      frontendResult: frontendQA,
    });

    lastQuality = scoring;
    const currentQuality = scoring?.overallScore ?? 0;

    if (currentQuality >= targetQuality) {
      converged = true;
    } else if (iteration < maxIterations) {
      await ctx.breakpoint({
        question: `Quality: ${currentQuality}/${targetQuality}. Issues: ${JSON.stringify(scoring?.criticalIssues || [])}. Fix and retry?`,
        title: `Quality Gate (iteration ${iteration})`,
        context: {}
      });
    }
  }

  // Phase 4: Final review
  const review = await ctx.task(finalReviewTask, {
    converged,
    currentQuality: lastQuality?.overallScore ?? 0,
    targetQuality,
    iterations: iteration,
    lastQuality,
    projectName: 'fpl-picker'
  });

  // Final approval breakpoint
  await ctx.breakpoint({
    question: `Quality: ${lastQuality?.overallScore}/${targetQuality}. ${review?.verdict}. Approve?`,
    title: 'Final Review',
    context: {}
  });

  return {
    success: converged,
    quality: lastQuality?.overallScore,
    iterations: iteration,
    review
  };
}
