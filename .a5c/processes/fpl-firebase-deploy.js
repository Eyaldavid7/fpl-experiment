/**
 * @process fpl-firebase-deploy
 * @description Deploy FPL Picker to Firebase (Hosting + Firestore) and add database
 *              integration to save imported/optimized teams persistently.
 * @inputs { projectName: string, targetQuality: number, maxIterations: number }
 * @outputs { success: boolean, iterations: number, finalQuality: number, artifacts: object }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

// ============================================================================
// MAIN PROCESS
// ============================================================================

export async function process(inputs, ctx) {
  const {
    projectName = 'fpl-picker',
    targetQuality = 85,
    maxIterations = 3
  } = inputs;

  // ==========================================================================
  // PHASE 1: PLANNING - Analyze codebase and plan Firebase integration
  // ==========================================================================

  const plan = await ctx.task(planFirebaseIntegrationTask, {
    projectName,
    scope: inputs.scope
  });

  await ctx.breakpoint({
    question: 'Review the Firebase deployment and Firestore integration plan. Approve to proceed?',
    title: 'Firebase Integration Plan Review',
    context: {
      runId: ctx.runId,
      files: [
        { path: `tasks/${plan.effectId}/result.json`, format: 'code', language: 'json' }
      ]
    }
  });

  // ==========================================================================
  // PHASE 2: FIREBASE PROJECT SETUP
  // ==========================================================================

  const firebaseSetup = await ctx.task(setupFirebaseProjectTask, {
    projectName,
    scope: inputs.scope
  });

  const firebaseVerification = await ctx.task(verifyFirebaseSetupTask, {
    projectName,
    setupResult: firebaseSetup
  });

  await ctx.breakpoint({
    question: `Firebase project setup complete. Verified: ${firebaseVerification.verified ? 'YES' : 'NO'}. Continue to Firestore integration?`,
    title: 'Firebase Setup Verification',
    context: { runId: ctx.runId }
  });

  // ==========================================================================
  // PHASE 3: FIRESTORE INTEGRATION - Add Firebase SDK and save teams
  // ==========================================================================

  // 3a: Install Firebase SDK and create Firestore service
  const firestoreService = await ctx.task(createFirestoreServiceTask, {
    projectName,
    plan,
    firebaseSetup
  });

  // 3b: Integrate save/load into optimizer page
  const firestoreUI = await ctx.task(integrateFirestoreUITask, {
    projectName,
    plan,
    firestoreService
  });

  // 3c: Verify Firestore integration
  const firestoreVerification = await ctx.task(verifyFirestoreIntegrationTask, {
    projectName,
    firestoreService,
    firestoreUI
  });

  await ctx.breakpoint({
    question: `Firestore integration complete. Verified: ${firestoreVerification.verified ? 'YES' : 'NO'}. Continue to deployment?`,
    title: 'Firestore Integration Verification',
    context: { runId: ctx.runId }
  });

  // ==========================================================================
  // PHASE 4: DEPLOY TO FIREBASE
  // ==========================================================================

  const deployment = await ctx.task(deployToFirebaseTask, {
    projectName,
    firebaseSetup
  });

  const deployVerification = await ctx.task(verifyDeploymentTask, {
    projectName,
    deployment
  });

  await ctx.breakpoint({
    question: `Deployment complete. Verified: ${deployVerification.verified ? 'YES' : 'NO'}. Continue to quality convergence?`,
    title: 'Deployment Verification',
    context: { runId: ctx.runId }
  });

  // ==========================================================================
  // PHASE 5: QUALITY CONVERGENCE LOOP
  // ==========================================================================

  let iteration = 0;
  let currentQuality = 0;
  let converged = false;
  const iterationResults = [];

  while (iteration < maxIterations && !converged) {
    iteration++;

    const [frontendCheck, firestoreCheck, deployCheck] = await ctx.parallel.all([
      () => ctx.task(frontendBuildCheckTask, { projectName, iteration }),
      () => ctx.task(firestoreFlowCheckTask, { projectName, iteration }),
      () => ctx.task(deploymentHealthCheckTask, { projectName, iteration })
    ]);

    const qualityScore = await ctx.task(qualityScoringTask, {
      projectName,
      iteration,
      frontendCheck,
      firestoreCheck,
      deployCheck,
      targetQuality
    });

    currentQuality = qualityScore.overallScore || 0;

    iterationResults.push({
      iteration,
      quality: currentQuality,
      frontendCheck,
      firestoreCheck,
      deployCheck,
      qualityScore
    });

    if (currentQuality >= targetQuality) {
      converged = true;
    } else if (iteration < maxIterations) {
      const fixes = await ctx.task(applyFixesTask, {
        projectName,
        iteration,
        qualityScore,
        frontendCheck,
        firestoreCheck,
        deployCheck
      });

      await ctx.breakpoint({
        question: `Quality iteration ${iteration}: ${currentQuality}/${targetQuality}. Fixes applied. Continue?`,
        title: `Quality Iteration ${iteration}`,
        context: { runId: ctx.runId }
      });
    }
  }

  // ==========================================================================
  // PHASE 6: FINAL REVIEW
  // ==========================================================================

  const finalReview = await ctx.task(finalReviewTask, {
    projectName,
    iterationResults,
    converged,
    currentQuality,
    targetQuality
  });

  await ctx.breakpoint({
    question: `Implementation complete. Quality: ${currentQuality}/${targetQuality}. ${finalReview.verdict || 'Ready for review.'}. Approve?`,
    title: 'Final Review',
    context: { runId: ctx.runId }
  });

  return {
    success: converged,
    iterations: iteration,
    finalQuality: currentQuality,
    targetQuality,
    converged,
    iterationResults,
    finalReview,
    artifacts: {
      plan: 'artifacts/plan.md',
      finalReport: 'artifacts/final-report.md'
    }
  };
}

// ============================================================================
// TASK DEFINITIONS
// ============================================================================

export const planFirebaseIntegrationTask = defineTask('plan-firebase', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Plan Firebase deployment and Firestore integration',
  description: 'Analyze codebase and create detailed plan for Firebase deployment + Firestore team saving',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack architect specializing in Next.js, Firebase, and GCP',
      task: `Create a detailed implementation plan for deploying the FPL Picker app to Firebase and adding Firestore integration to save teams.

The app is at /Users/eyaldavid/fpl picker with:
- Next.js 15 frontend in /frontend (React 19, TanStack Query, Tailwind, Zustand)
- Python FastAPI backend in /backend (PuLP, DEAP, scikit-learn)
- Screenshot import for detecting FPL players
- Existing optimization engine (ILP/GA)

SCOPE:
1. FIREBASE PROJECT: Create a new Firebase project "fpl-picker" (or similar available ID). Initialize Firebase Hosting for the Next.js frontend static export.

2. FIRESTORE DATABASE: Create Firestore collections for:
   - "teams" collection: saved team snapshots with player IDs, names, positions, formation, timestamp, source (import/optimize)
   - "optimizations" collection: optimization results with squad, bench, captain, formation, predicted points, timestamp

3. FIREBASE SDK: Install firebase package in frontend. Create a firebase config module. Create Firestore service with CRUD operations for teams.

4. UI INTEGRATION: After screenshot import or optimization:
   - Auto-save team to Firestore
   - Show "Saved Teams" section with list of previous teams
   - Allow loading a saved team
   - Show save confirmation toast

5. DEPLOYMENT: Configure firebase.json for static Next.js export. Deploy frontend to Firebase Hosting.

6. BACKEND: Keep backend on existing infrastructure (Railway) - only deploy frontend to Firebase. The backend API URL will be configured as an environment variable.

NOTE: The existing GCP account has project "finance-categorizer-fbbb1". We need a NEW Firebase project.

Plan should include every file that needs to be created or modified.`,
      context: { projectName: args.projectName, scope: args.scope },
      instructions: [
        'Read the current frontend structure to understand integration points',
        'Plan Firebase config and SDK setup',
        'Plan Firestore collection schemas',
        'Plan UI changes for save/load teams',
        'Plan deployment configuration',
        'List all files to create/modify'
      ],
      outputFormat: 'JSON with phases (array of {name, steps: array of {file, action, description}}), risks (array), dependencies (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['phases'],
      properties: {
        phases: { type: 'array' },
        risks: { type: 'array' },
        dependencies: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['planning']
}));

export const setupFirebaseProjectTask = defineTask('setup-firebase', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Set up Firebase project and configuration',
  description: 'Create Firebase project, initialize hosting, create Firestore database, add config files',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior DevOps engineer with Firebase and GCP expertise',
      task: `Set up Firebase for the FPL Picker app at /Users/eyaldavid/fpl picker.

Perform ALL of the following steps:

1. CREATE FIREBASE PROJECT:
   - Run: firebase projects:create fpl-picker-app --display-name "FPL Picker" 2>&1
   - If the ID is taken, try: fpl-picker-app-<random4digits>
   - Note the project ID for later steps

2. SET DEFAULT PROJECT:
   - Create /Users/eyaldavid/fpl picker/.firebaserc with the project ID
   - Run: firebase use <project-id> (from the project root)

3. CREATE FIREBASE CONFIG FILES:
   - Create /Users/eyaldavid/fpl picker/firebase.json with hosting config for Next.js static export:
     {
       "hosting": {
         "public": "frontend/out",
         "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
         "rewrites": [{ "source": "**", "destination": "/index.html" }]
       },
       "firestore": {
         "rules": "firestore.rules",
         "indexes": "firestore.indexes.json"
       }
     }

4. CREATE FIRESTORE RULES:
   - Create /Users/eyaldavid/fpl picker/firestore.rules allowing read/write for now (open access for simplicity):
     rules_version = '2';
     service cloud.firestore {
       match /databases/{database}/documents {
         match /{document=**} {
           allow read, write: if true;
         }
       }
     }

5. CREATE FIRESTORE INDEXES:
   - Create /Users/eyaldavid/fpl picker/firestore.indexes.json with empty indexes:
     { "indexes": [], "fieldOverrides": [] }

6. ENABLE FIRESTORE:
   - Run: firebase firestore:databases:create default --location=us-east1 --project <project-id> 2>&1
   - If it fails because it exists, that's fine

7. UPDATE NEXT.JS CONFIG for static export:
   - Edit /Users/eyaldavid/fpl picker/frontend/next.config.ts to add: output: 'export'
   - Also add: images: { unoptimized: true } (required for static export)

8. ADD FIREBASE WEB APP:
   - Run: firebase apps:create web "FPL Picker Web" --project <project-id> 2>&1
   - Run: firebase apps:sdkconfig web --project <project-id> 2>&1 to get the config
   - Save the Firebase config values

IMPORTANT: Actually run ALL commands and create ALL files. Return the Firebase project ID and config.`,
      context: { projectName: args.projectName },
      instructions: [
        'Create Firebase project via CLI',
        'Create all config files',
        'Enable Firestore',
        'Configure Next.js for static export',
        'Create Firebase web app and get SDK config',
        'Return project ID, app config, and files created'
      ],
      outputFormat: 'JSON with projectId (string), firebaseConfig (object), filesCreated (array), filesModified (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['projectId', 'summary'],
      properties: {
        projectId: { type: 'string' },
        firebaseConfig: { type: 'object' },
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['setup', 'firebase']
}));

export const verifyFirebaseSetupTask = defineTask('verify-firebase-setup', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Firebase project setup',
  description: 'Check that Firebase project, config files, and Firestore are properly set up',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer with Firebase expertise',
      task: `Verify the Firebase setup for FPL Picker at /Users/eyaldavid/fpl picker:
1. Check firebase.json exists and is valid JSON
2. Check .firebaserc exists and has a project ID
3. Check firestore.rules exists
4. Check firestore.indexes.json exists
5. Check next.config.ts has output: 'export'
6. Run: firebase projects:list 2>&1 to verify project exists
7. Run: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1 | tail -20 to check types
8. Fix any issues found

Return verified: true/false and any issues.`,
      context: { projectName: args.projectName },
      instructions: ['Verify all config files', 'Check Firebase CLI access', 'Fix issues'],
      outputFormat: 'JSON with verified (boolean), issues (array), checks (array of {name, passed, details})'
    },
    outputSchema: {
      type: 'object',
      required: ['verified'],
      properties: {
        verified: { type: 'boolean' },
        issues: { type: 'array' },
        checks: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'firebase']
}));

export const createFirestoreServiceTask = defineTask('create-firestore-service', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Install Firebase SDK and create Firestore service',
  description: 'Add Firebase package, create config module, create Firestore CRUD service for teams',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/TypeScript developer with Firebase Firestore expertise',
      task: `Add Firebase SDK and create Firestore service for the FPL Picker app at /Users/eyaldavid/fpl picker.

STEP 1: Install Firebase
- Run: cd "/Users/eyaldavid/fpl picker/frontend" && npm install firebase 2>&1

STEP 2: Create Firebase config module
- Create /Users/eyaldavid/fpl picker/frontend/src/lib/firebase.ts:
  - Import and initialize Firebase app with the config from the Firebase project
  - Export the Firestore instance
  - Use the Firebase config values that were set up (check .firebaserc for project ID, and use firebase apps:sdkconfig to get real config values)
  - Run: firebase apps:sdkconfig web --project $(cat "/Users/eyaldavid/fpl picker/.firebaserc" | grep -o '"default": "[^"]*"' | cut -d'"' -f4) 2>&1

STEP 3: Create Firestore service
- Create /Users/eyaldavid/fpl picker/frontend/src/lib/firestore.ts with:

  Types:
  - SavedTeam: { id: string, name: string, playerIds: number[], players: {id, name, position, team}[], formation: string, source: 'import' | 'optimize', predictedPoints?: number, totalCost?: number, captain?: string, viceCaptain?: string, createdAt: Date, updatedAt: Date }

  Functions:
  - saveTeam(team: Omit<SavedTeam, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> - saves team to "teams" collection, returns doc ID
  - getTeams(): Promise<SavedTeam[]> - gets all teams ordered by createdAt desc
  - getTeam(id: string): Promise<SavedTeam | null> - gets a single team by ID
  - deleteTeam(id: string): Promise<void> - deletes a team
  - updateTeamName(id: string, name: string): Promise<void> - renames a team

STEP 4: Create React Query hooks
- Add to /Users/eyaldavid/fpl picker/frontend/src/hooks/useApi.ts (or create a new useFirestore.ts):
  - useSavedTeams(): query that fetches all saved teams
  - useSaveTeam(): mutation that saves a team
  - useDeleteTeam(): mutation that deletes a team
  - useUpdateTeamName(): mutation that renames a team

IMPORTANT: Actually write all code. Check that the Firebase config values are real (from firebase apps:sdkconfig). Return summary of files created/modified.`,
      context: { projectName: args.projectName },
      instructions: [
        'Install Firebase npm package',
        'Get real Firebase config from CLI',
        'Create firebase.ts config module',
        'Create firestore.ts service with CRUD operations',
        'Create React Query hooks for Firestore operations',
        'Return files created/modified'
      ],
      outputFormat: 'JSON with filesCreated (array), filesModified (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['firestore', 'sdk']
}));

export const integrateFirestoreUITask = defineTask('integrate-firestore-ui', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Integrate Firestore save/load into optimizer page',
  description: 'Add save team button, saved teams list, and load team functionality to the optimizer page',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior React/Next.js developer with Tailwind and UX expertise',
      task: `Add Firestore save/load team functionality to the FPL Picker optimizer page.

Working directory: /Users/eyaldavid/fpl picker

Read the current optimizer page at /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx first.

CHANGES TO MAKE:

1. SAVED TEAMS COMPONENT:
Create /Users/eyaldavid/fpl picker/frontend/src/components/SavedTeams.tsx:
- A card showing "Saved Teams" with a list of previously saved teams
- Each saved team shows: name, formation, date saved, source badge (imported/optimized), predicted points
- Click a saved team to load it (set the player IDs as imported squad)
- Delete button (with confirmation) for each team
- Inline rename capability (click team name to edit)
- Empty state when no teams are saved
- Loading skeleton while fetching
- Style: match existing dark theme with fpl-card, fpl-badge styling

2. OPTIMIZER PAGE INTEGRATION:
Modify /Users/eyaldavid/fpl picker/frontend/src/app/optimizer/page.tsx:

a) After screenshot import ("Optimize with This Squad" button), add a "Save Team" button that saves the imported squad to Firestore:
   - Auto-generate name like "Imported Team - Mar 2, 2026"
   - Save player IDs, names, positions from the matched players data
   - Show a success toast/notification

b) After optimization results, add a "Save Result" button that saves the optimized squad:
   - Auto-generate name like "Optimized 4-4-2 - Mar 2, 2026"
   - Save full squad with formation, captain, vice captain, predicted points, total cost
   - Show a success toast

c) Add the SavedTeams component above the "Ready to Optimize" empty state, and also show it when results are displayed

d) When a saved team is loaded, set the importedPlayerIds and trigger fixture/suggestion fetching (same as screenshot import flow)

3. TOAST NOTIFICATIONS:
Use the existing Toast component if available, or create a simple one. Show success/error messages for save/delete operations.

IMPORTANT: Actually write all code. Read the current page first to understand the data flow.`,
      context: { projectName: args.projectName },
      instructions: [
        'Read current optimizer page and components',
        'Create SavedTeams component',
        'Add save buttons after import and optimization',
        'Add load team functionality',
        'Add toast notifications',
        'Return files created/modified'
      ],
      outputFormat: 'JSON with filesCreated (array), filesModified (array), components (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        filesModified: { type: 'array', items: { type: 'string' } },
        components: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'firestore', 'ui']
}));

export const verifyFirestoreIntegrationTask = defineTask('verify-firestore', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Firestore integration',
  description: 'Check Firebase SDK setup, Firestore service, and UI integration compile correctly',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify the Firestore integration in the FPL Picker app at /Users/eyaldavid/fpl picker:
1. Check firebase.ts has valid Firebase config and initializes app + Firestore
2. Check firestore.ts has all CRUD operations (saveTeam, getTeams, deleteTeam, updateTeamName)
3. Check hooks exist for all Firestore operations
4. Check SavedTeams component exists and imports correctly
5. Check optimizer page has save buttons and SavedTeams component
6. Build the frontend: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1 | tail -30
7. Fix any TypeScript errors, missing imports, or type mismatches
8. If there are build errors, fix them and verify again

Return verified: true/false and any issues.`,
      context: { projectName: args.projectName },
      instructions: ['Read all new/modified files', 'Check types and imports', 'Build frontend', 'Fix issues'],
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
  labels: ['verification', 'firestore']
}));

export const deployToFirebaseTask = defineTask('deploy-firebase', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deploy to Firebase Hosting',
  description: 'Build Next.js static export and deploy to Firebase Hosting',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior DevOps engineer with Firebase deployment expertise',
      task: `Deploy the FPL Picker frontend to Firebase Hosting.

Working directory: /Users/eyaldavid/fpl picker

STEPS:

1. ENSURE STATIC EXPORT CONFIG:
   - Read /Users/eyaldavid/fpl picker/frontend/next.config.ts
   - Ensure it has output: 'export' and images: { unoptimized: true }
   - If using API routes or server components that won't work with static export, fix them

2. SET ENVIRONMENT VARIABLES:
   - Create /Users/eyaldavid/fpl picker/frontend/.env.production with:
     NEXT_PUBLIC_API_BASE_URL=https://fpl-picker-production.up.railway.app (or the current Railway URL)
   - Check the existing .env or .env.example for the correct backend URL

3. BUILD THE FRONTEND:
   - Run: cd "/Users/eyaldavid/fpl picker/frontend" && npm run build 2>&1
   - This should create the /out directory with the static export
   - If there are build errors, fix them and try again

4. DEPLOY TO FIREBASE:
   - Run from project root: cd "/Users/eyaldavid/fpl picker" && firebase deploy --only hosting 2>&1
   - Note the hosting URL from the output

5. DEPLOY FIRESTORE RULES:
   - Run: cd "/Users/eyaldavid/fpl picker" && firebase deploy --only firestore:rules 2>&1

6. VERIFY DEPLOYMENT:
   - Note the deployed URL (typically https://<project-id>.web.app)
   - Return the URL

IMPORTANT: Actually run all commands. If build fails, debug and fix. Return the deployed URL and summary.`,
      context: { projectName: args.projectName },
      instructions: [
        'Ensure static export config',
        'Set production environment variables',
        'Build frontend',
        'Deploy to Firebase Hosting',
        'Deploy Firestore rules',
        'Return deployed URL'
      ],
      outputFormat: 'JSON with deployedUrl (string), buildSuccess (boolean), deploySuccess (boolean), filesModified (array), summary (string)'
    },
    outputSchema: {
      type: 'object',
      required: ['summary'],
      properties: {
        deployedUrl: { type: 'string' },
        buildSuccess: { type: 'boolean' },
        deploySuccess: { type: 'boolean' },
        filesModified: { type: 'array' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deployment', 'firebase']
}));

export const verifyDeploymentTask = defineTask('verify-deployment', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Firebase deployment',
  description: 'Check the deployed site is accessible and working',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify the Firebase Hosting deployment:
1. Check firebase deploy output was successful
2. Run: firebase hosting:channel:list 2>&1 to see hosting info
3. Check the /out directory was created with HTML files
4. Verify firebase.json is correctly configured
5. Check Firestore rules were deployed: firebase firestore:rules:list 2>&1 or similar
6. Return verification status

Return verified: true/false and the deployed URL.`,
      context: { projectName: args.projectName },
      instructions: ['Check deployment status', 'Verify hosting', 'Check Firestore rules'],
      outputFormat: 'JSON with verified (boolean), deployedUrl (string), issues (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['verified'],
      properties: {
        verified: { type: 'boolean' },
        deployedUrl: { type: 'string' },
        issues: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'deployment']
}));

export const frontendBuildCheckTask = defineTask('frontend-build-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend build check',
  description: 'Build frontend and check for errors',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Frontend QA engineer',
      task: `Run quality checks on the FPL Picker frontend at /Users/eyaldavid/fpl picker:
1. Type check: cd "/Users/eyaldavid/fpl picker/frontend" && npx tsc --noEmit 2>&1 | tail -40
2. Build: cd "/Users/eyaldavid/fpl picker/frontend" && npm run build 2>&1 | tail -40
3. Check for unused imports
4. Verify Firebase config is present and valid
5. Fix any issues found`,
      context: { projectName: args.projectName, iteration: args.iteration },
      instructions: ['Type check', 'Build', 'Fix issues'],
      outputFormat: 'JSON with passed (boolean), buildSuccess (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'buildSuccess'],
      properties: {
        passed: { type: 'boolean' },
        buildSuccess: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'frontend', `iteration-${args.iteration}`]
}));

export const firestoreFlowCheckTask = defineTask('firestore-flow-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Firestore data flow check',
  description: 'Verify Firestore service, hooks, and UI integration are complete and correct',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Integration QA engineer',
      task: `Check Firestore integration data flow in the FPL Picker app at /Users/eyaldavid/fpl picker:
1. Read firebase.ts - verify Firebase is initialized
2. Read firestore.ts - verify all CRUD operations
3. Read the Firestore hooks - verify they wrap the service correctly
4. Read SavedTeams component - verify it uses hooks correctly
5. Read optimizer page - verify save buttons call the save mutation
6. Verify data types are consistent across service -> hooks -> components
7. Fix any issues found`,
      context: { projectName: args.projectName, iteration: args.iteration },
      instructions: ['Trace data flow from Firestore to UI', 'Check type consistency', 'Fix issues'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: {
        passed: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'firestore', `iteration-${args.iteration}`]
}));

export const deploymentHealthCheckTask = defineTask('deployment-health-check', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Deployment health check',
  description: 'Verify Firebase deployment config and accessibility',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps QA engineer',
      task: `Check deployment health for FPL Picker at /Users/eyaldavid/fpl picker:
1. Verify firebase.json is valid
2. Check .firebaserc has correct project
3. Verify next.config.ts has static export
4. Check /out directory exists (if built)
5. Verify Firestore rules file is valid
6. Run firebase hosting:sites:list 2>&1 to check hosting status
7. Fix any issues`,
      context: { projectName: args.projectName, iteration: args.iteration },
      instructions: ['Check deployment config', 'Verify hosting', 'Fix issues'],
      outputFormat: 'JSON with passed (boolean), issues (array), fixes (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['passed'],
      properties: {
        passed: { type: 'boolean' },
        issues: { type: 'array' },
        fixes: { type: 'array' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'deployment', `iteration-${args.iteration}`]
}));

export const qualityScoringTask = defineTask('quality-scoring', (args, taskCtx) => ({
  kind: 'agent',
  title: `Score quality (iteration ${args.iteration})`,
  description: 'Comprehensive quality scoring across all checks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior QA lead',
      task: `Score the overall quality of the Firebase deployment and Firestore integration:

Frontend check: ${JSON.stringify(args.frontendCheck)}
Firestore check: ${JSON.stringify(args.firestoreCheck)}
Deployment check: ${JSON.stringify(args.deployCheck)}
Target quality: ${args.targetQuality}

Score 0-100 across these dimensions:
- Build Success (25%): Does the frontend compile and build without errors?
- Firestore Integration (30%): Is the full save/load flow implemented correctly?
- Deployment (25%): Is Firebase Hosting configured and deployed?
- Code Quality (20%): Clean code, proper types, error handling?

Provide specific recommendations for improvement if score < target.`,
      context: args,
      instructions: ['Analyze all check results', 'Score each dimension', 'Calculate weighted overall', 'Provide recommendations'],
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

export const applyFixesTask = defineTask('apply-fixes', (args, taskCtx) => ({
  kind: 'agent',
  title: `Apply quality fixes (iteration ${args.iteration})`,
  description: 'Fix issues identified in quality checks',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior full-stack developer',
      task: `Fix the issues found in quality checks for the FPL Picker app at /Users/eyaldavid/fpl picker:

Quality score: ${JSON.stringify(args.qualityScore)}
Frontend issues: ${JSON.stringify(args.frontendCheck)}
Firestore issues: ${JSON.stringify(args.firestoreCheck)}
Deployment issues: ${JSON.stringify(args.deployCheck)}

Fix all critical issues and as many recommendations as possible. Focus on:
1. Compilation/build errors first
2. Type mismatches
3. Missing imports
4. Firestore integration issues
5. Deployment configuration issues

IMPORTANT: Actually fix the code. Then rebuild: cd "/Users/eyaldavid/fpl picker/frontend" && npm run build 2>&1 | tail -20. Return summary.`,
      context: args,
      instructions: ['Fix critical issues first', 'Then address recommendations', 'Rebuild and verify'],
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
  title: 'Final implementation review',
  description: 'Comprehensive final assessment of Firebase deployment and Firestore integration',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Principal engineer and reviewer',
      task: `Final review of the FPL Picker Firebase deployment and Firestore integration:

Converged: ${args.converged}
Final quality: ${args.currentQuality}/${args.targetQuality}
Iterations: ${JSON.stringify(args.iterationResults?.length || 0)}

Review:
1. Firebase project created and configured
2. Firestore database set up with rules
3. Firebase SDK installed and initialized
4. Firestore service with CRUD operations for teams
5. React Query hooks for Firestore operations
6. SavedTeams component with load/save/delete functionality
7. Optimizer page integrates save buttons and saved teams list
8. Frontend builds as static export
9. Deployed to Firebase Hosting
10. No TypeScript errors or broken imports

Provide verdict and the deployed URL.`,
      context: args,
      instructions: ['Assess overall completion', 'Verify all requirements met', 'Provide verdict'],
      outputFormat: 'JSON with verdict (string), approved (boolean), confidence (number), deployedUrl (string), strengths (array), concerns (array)'
    },
    outputSchema: {
      type: 'object',
      required: ['verdict', 'approved'],
      properties: {
        verdict: { type: 'string' },
        approved: { type: 'boolean' },
        confidence: { type: 'number' },
        deployedUrl: { type: 'string' },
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
