/**
 * @process fpl-security-usability-hardening
 * @description Fix all pentest findings and iterate until security ≥ 90/100
 *   and usability ≥ 95/100.
 * @inputs { targetSecurity: number, targetUsability: number, maxIterations: number }
 * @outputs { success: boolean, securityScore: number, usabilityScore: number }
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

const PROJECT = '/Users/eyaldavid/fpl picker';

// =====================================================================
// Phase 1 — Backend Security Hardening
// =====================================================================

const backendSecurityHardening = defineTask('backend-security-hardening', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Backend security hardening — disable swagger, add rate limiting, pin deps, protect admin endpoints',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior backend security engineer',
      task: `Harden the FastAPI backend for the FPL Picker application. Apply ALL of the following security fixes:

PROJECT: ${PROJECT}

READ THESE FILES FIRST:
- ${PROJECT}/backend/app/main.py
- ${PROJECT}/backend/app/config.py
- ${PROJECT}/backend/app/middleware.py
- ${PROJECT}/backend/app/api/endpoints/data.py
- ${PROJECT}/backend/requirements.txt

FIXES TO APPLY:

1. DISABLE SWAGGER UI IN PRODUCTION (FPL-005):
   In main.py, check if the environment variable ENV == "production". If so, set docs_url=None and openapi_url=None. Otherwise keep them.
   Edit the create_app() function:
   \`\`\`python
   import os
   is_production = os.getenv("ENV", "").lower() == "production"
   app = FastAPI(
       ...
       docs_url=None if is_production else "/api/docs",
       openapi_url=None if is_production else "/api/openapi.json",
       ...
   )
   \`\`\`

2. ADD RATE LIMITING (FPL-007):
   - Add "slowapi==0.1.9" to requirements.txt
   - In main.py, add slowapi rate limiter:
   \`\`\`python
   from slowapi import Limiter, _rate_limit_exceeded_handler
   from slowapi.util import get_remote_address
   from slowapi.errors import RateLimitExceeded

   limiter = Limiter(key_func=get_remote_address)
   app.state.limiter = limiter
   app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
   \`\`\`
   - Also export the limiter so endpoints can use it, or attach it to the app and import from there.

3. PROTECT /api/data/refresh (FPL-006):
   In data.py, add rate limiting AND an optional API key check:
   - Add to config.py: admin_api_key: str = "" (with env prefix so it reads FPL_ADMIN_API_KEY)
   - In data.py refresh endpoint, add rate limit decorator: @limiter.limit("5/hour")
   - Add an optional API key header check: if settings has an admin_api_key set, require X-Admin-Key header to match.
   \`\`\`python
   from fastapi import Header, Request
   from slowapi import Limiter
   # get the limiter from the app

   @router.post("/refresh")
   async def refresh_data(request: Request, x_admin_key: str | None = Header(None)) -> dict:
       settings = get_settings()
       if settings.admin_api_key and x_admin_key != settings.admin_api_key:
           raise HTTPException(status_code=403, detail="Invalid or missing admin key")
       # ... existing logic
   \`\`\`

4. PIN ALL PYTHON DEPENDENCIES (FPL-008):
   Run the following command to get current installed versions and pin them:
   cd "${PROJECT}/backend" && source venv/bin/activate 2>/dev/null; pip freeze 2>/dev/null | head -100

   If pip freeze works, use those pinned versions. If not, manually pin the major packages to reasonable recent versions:
   fastapi==0.115.0, uvicorn[standard]==0.30.0, pulp==2.8.0, numpy==1.26.4, pandas==2.2.2,
   scikit-learn==1.5.1, statsmodels==0.14.2, xgboost==2.1.0, httpx==0.27.0, pydantic==2.9.0,
   pydantic-settings==2.5.0, python-dotenv==1.0.1, shap==0.45.1, deap==1.4.1, aiofiles==24.1.0,
   google-generativeai==0.8.0, python-multipart==0.0.12, slowapi==0.1.9

   ALSO add separate dev dependencies section or keep test deps at bottom:
   pytest, pytest-asyncio, ruff (these can stay unpinned or pinned).

5. ADD SECURITY HEADERS MIDDLEWARE TO BACKEND (bonus hardening):
   In middleware.py, add a SecurityHeadersMiddleware that adds these headers to all responses:
   - X-Content-Type-Options: nosniff
   - X-Frame-Options: DENY
   - X-XSS-Protection: 0
   - Referrer-Policy: strict-origin-when-cross-origin
   - Permissions-Policy: camera=(), microphone=(), geolocation=()

   Register it in main.py.

AFTER ALL CHANGES:
1. Verify syntax: cd "${PROJECT}/backend" && python -c "import app.main" 2>&1
2. Check requirements are valid: cat "${PROJECT}/backend/requirements.txt"

Return JSON: {
  filesModified: string[],
  swaggerDisabled: boolean,
  rateLimitingAdded: boolean,
  depsPinned: boolean,
  refreshProtected: boolean,
  securityHeadersAdded: boolean,
  syntaxCheck: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read ALL existing files before making changes',
        'Make minimal, focused edits — do not rewrite entire files',
        'Use the Edit tool for modifications, not Write',
        'Test that Python imports still work after changes',
        'Actually edit the files — do not just describe changes'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success'],
      properties: {
        success: { type: 'boolean' },
        filesModified: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['backend', 'security', 'implementation']
}));

// =====================================================================
// Phase 2 — Frontend & Firebase Security Hardening
// =====================================================================

const frontendSecurityHardening = defineTask('frontend-security-hardening', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Frontend security — headers, Firestore rules, Firebase config',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior frontend security engineer',
      task: `Harden the frontend and Firebase configuration for the FPL Picker application.

PROJECT: ${PROJECT}

READ THESE FILES FIRST:
- ${PROJECT}/firebase.json
- ${PROJECT}/firestore.rules
- ${PROJECT}/.firebaserc
- ${PROJECT}/frontend/src/lib/firestore.ts
- ${PROJECT}/frontend/src/lib/firebase.ts

FIXES TO APPLY:

1. ADD SECURITY HEADERS TO FIREBASE HOSTING (FPL-004):
   Edit firebase.json to add headers to the hosting section:
   \`\`\`json
   {
     "hosting": {
       "public": "frontend/out",
       "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
       "cleanUrls": true,
       "rewrites": [{ "source": "**", "destination": "/index.html" }],
       "headers": [
         {
           "source": "**",
           "headers": [
             { "key": "X-Frame-Options", "value": "DENY" },
             { "key": "X-Content-Type-Options", "value": "nosniff" },
             { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
             { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
             { "key": "Content-Security-Policy", "value": "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://*.googleapis.com https://*.run.app https://*.firebaseio.com wss://*.firebaseio.com https://fantasy.premierleague.com; font-src 'self' data:; frame-ancestors 'none';" }
           ]
         }
       ]
     },
     "firestore": {
       "rules": "firestore.rules",
       "indexes": "firestore.indexes.json"
     }
   }
   \`\`\`

2. FIX FIRESTORE RULES (FPL-001, FPL-003):
   CRITICAL: The current rules protect the "savedTeams" collection but the app code uses "teams" collection!
   Look at firestore.ts — it has: const COLLECTION_NAME = "teams"

   Update firestore.rules to:
   - Match the actual collection name "teams" (not "savedTeams")
   - Add proper validation for document fields
   - Keep a deny-all default for other collections

   \`\`\`
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       // Teams collection — the actual collection used by the app
       match /teams/{teamId} {
         allow read: if true;

         allow create: if request.resource.data.keys().hasAny(['name', 'playerIds'])
                       && request.resource.data.size() <= 20;

         allow update: if request.resource.data.keys().hasAny(['name', 'playerIds'])
                       && request.resource.data.size() <= 20;

         allow delete: if true;
       }

       // Deny everything else by default
       match /{document=**} {
         allow read, write: if false;
       }
     }
   }
   \`\`\`

   Note: We keep read/delete open because this is a personal app without auth.
   The key fix is that the rules now ACTUALLY MATCH the collection being used.

3. UPDATE .firebaserc TO INCLUDE FIRESTORE PROJECT:
   The Firestore database is in project "finance-categorizer-fbbb1", not "fpl-picker-app".
   Update .firebaserc to add a target for the firestore project:
   \`\`\`json
   {
     "projects": {
       "default": "fpl-picker-app",
       "firestore": "finance-categorizer-fbbb1"
     }
   }
   \`\`\`

AFTER ALL CHANGES:
1. Verify firebase.json is valid JSON: cd "${PROJECT}" && node -e "JSON.parse(require('fs').readFileSync('firebase.json','utf8')); console.log('firebase.json OK')"
2. Verify firestore.rules file: cat "${PROJECT}/firestore.rules"
3. Verify .firebaserc: cat "${PROJECT}/.firebaserc"

Return JSON: {
  filesModified: string[],
  securityHeadersAdded: boolean,
  firestoreRulesFixed: boolean,
  firebaseRcUpdated: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read ALL existing files before making changes',
        'Use the Edit tool for modifications',
        'Verify JSON files are valid after editing',
        'Actually edit the files'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success'],
      properties: {
        success: { type: 'boolean' },
        filesModified: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'security', 'firebase']
}));

// =====================================================================
// Phase 3 — Build, Deploy, and Deploy Firestore Rules
// =====================================================================

const buildAndDeploy = defineTask('build-and-deploy', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build frontend, deploy hosting + Firestore rules + backend',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'DevOps engineer',
      task: `Build and deploy all components of the FPL Picker application after security hardening.

PROJECT: ${PROJECT}

STEPS:

1. BUILD FRONTEND:
   cd "${PROJECT}/frontend" && npm run build 2>&1

2. DEPLOY FRONTEND (Firebase Hosting):
   cd "${PROJECT}" && firebase deploy --only hosting 2>&1

3. DEPLOY FIRESTORE RULES:
   The Firestore rules need to be deployed to the "finance-categorizer-fbbb1" project.
   cd "${PROJECT}" && firebase deploy --only firestore:rules --project finance-categorizer-fbbb1 2>&1

   If this fails because the project is not configured, try:
   cd "${PROJECT}" && firebase deploy --only firestore:rules --project finance-categorizer-fbbb1 --force 2>&1

4. DEPLOY BACKEND TO CLOUD RUN:
   cd "${PROJECT}/backend" && gcloud run deploy fpl-picker-new --source . --region us-east1 --allow-unauthenticated --set-env-vars="ENV=production" --quiet 2>&1

   If gcloud is not available or fails, note it in the result but don't block.

5. VERIFY DEPLOYMENTS:
   - curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-app.web.app/optimizer
   - curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-new-567427318686.us-east1.run.app/api/health 2>/dev/null || curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-backend-567427318686.us-east1.run.app/api/health 2>/dev/null

Return JSON: {
  frontendBuildPass: boolean,
  frontendDeployed: boolean,
  firestoreRulesDeployed: boolean,
  backendDeployed: boolean,
  frontendStatus: number,
  backendStatus: number,
  success: boolean,
  errors: string[]
}`,
      context: {},
      instructions: [
        'Run each step and capture output',
        'Continue even if one step fails — report all results',
        'Verify deployments with curl',
        'Actually run the commands'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success', 'frontendDeployed', 'firestoreRulesDeployed'],
      properties: {
        success: { type: 'boolean' },
        frontendDeployed: { type: 'boolean' },
        firestoreRulesDeployed: { type: 'boolean' },
        backendDeployed: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['deploy', 'build']
}));

// =====================================================================
// Phase 4 — Security Testing & Scoring (Convergence Loop)
// =====================================================================

const securityTest = defineTask('security-test', (args, taskCtx) => ({
  kind: 'agent',
  title: `Security re-test (iteration ${args.iteration || 1})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior penetration tester and security auditor',
      task: `Run a comprehensive security re-test of the FPL Picker application against production.
Score EACH finding from the original pentest report and calculate an overall security score (0-100).

PROJECT: ${PROJECT}
ITERATION: ${args.iteration || 1}
PREVIOUS SCORE: ${args.previousScore || 'N/A'}
PREVIOUS ISSUES: ${args.previousIssues ? JSON.stringify(args.previousIssues) : 'N/A'}

TEST EACH ORIGINAL FINDING:

1. FPL-001 — Firestore Anonymous Access (was CRITICAL, weight 20):
   Test: curl -s "https://firestore.googleapis.com/v1/projects/finance-categorizer-fbbb1/databases/(default)/documents/teams?pageSize=1" | head -20
   - If returns documents without auth → FAIL (0 points)
   - If returns permission denied or requires auth → PASS (20 points)
   - If returns documents but with validation rules active → PARTIAL (10 points)

2. FPL-002 — No Authentication (was CRITICAL, weight 15):
   Since this is a personal app, we'll score based on what protections exist:
   - Firestore rules with validation → 5 points
   - Admin endpoints protected → 5 points
   - Rate limiting present → 5 points

3. FPL-003 — Rules Drift (was HIGH, weight 10):
   Check: Read the deployed firestore.rules and compare with what should be deployed.
   Test: curl -s "https://firestore.googleapis.com/v1/projects/finance-categorizer-fbbb1/databases/(default)/documents/teams?pageSize=1"
   - If rules are now deployed and match source → PASS (10 points)
   - If still drifted → FAIL (0 points)

4. FPL-004 — Missing Security Headers (was MEDIUM, weight 10):
   Test: curl -sI https://fpl-picker-app.web.app/ | grep -iE "(x-frame|x-content-type|content-security|referrer-policy|permissions-policy)"
   - All 5 headers present → PASS (10 points)
   - 3-4 present → PARTIAL (6 points)
   - 0-2 present → FAIL (2 points)

5. FPL-005 — Swagger UI Exposed (was MEDIUM, weight 10):
   Find the actual backend URL first. Try both:
   curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-new-567427318686.us-east1.run.app/api/docs
   curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-backend-567427318686.us-east1.run.app/api/docs
   - Returns 404 or disabled → PASS (10 points)
   - Still returns 200 with Swagger UI → FAIL (0 points)
   NOTE: If backend wasn't redeployed yet, note this but don't mark as a regression.

6. FPL-006 — /api/data/refresh Unprotected (was MEDIUM, weight 10):
   Test: curl -s -X POST <backend_url>/api/data/refresh -w "\\n%{http_code}"
   - Returns 403/401 → PASS (10 points)
   - Returns 429 (rate limited) → PARTIAL (7 points)
   - Returns 200 with no protection → FAIL (0 points)

7. FPL-007 — No Rate Limiting (was MEDIUM, weight 10):
   Test by checking if slowapi is in requirements and middleware is configured.
   Read: ${PROJECT}/backend/requirements.txt and ${PROJECT}/backend/app/main.py
   - Rate limiting configured → PASS (10 points)
   - Not configured → FAIL (0 points)

8. FPL-008 — Deps Not Pinned (was LOW, weight 5):
   Check: cat ${PROJECT}/backend/requirements.txt | head -5
   - Versions pinned (e.g., fastapi==X.Y.Z) → PASS (5 points)
   - Not pinned → FAIL (0 points)

9. FPL-009 — Firebase Keys Exposed (LOW, weight 3):
   This is expected for client-side Firebase. Give 3 points if the keys are restricted or 2 points regardless (accepted risk).

10. FPL-010 — localStorage Data (LOW, weight 3):
    Give 2 points if CSP header is present (mitigates XSS risk). Give 1 point otherwise.

11. FPL-011/012 — Architecture (INFO, weight 4):
    Give 2 points for each: project consolidation awareness, API surface documentation.

SCORING:
- Add up points from each finding (max 100)
- Record which findings PASS, PARTIAL, or FAIL
- List specific issues that still need fixing
- Provide actionable recommendations for remaining fixes

Return JSON: {
  overallScore: number (0-100),
  findings: [
    { id: string, title: string, status: "pass"|"partial"|"fail", points: number, maxPoints: number, evidence: string }
  ],
  passedCount: number,
  failedCount: number,
  partialCount: number,
  remainingIssues: string[],
  recommendations: string[],
  success: boolean
}`,
      context: {},
      instructions: [
        'Actually run curl commands to test production endpoints',
        'Read local files to verify code changes',
        'Be objective and evidence-based in scoring',
        'Test against PRODUCTION URLs, not localhost',
        'Return accurate scores with evidence'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore', 'findings', 'success'],
      properties: {
        overallScore: { type: 'number' },
        success: { type: 'boolean' },
        findings: { type: 'array' },
        remainingIssues: { type: 'array', items: { type: 'string' } },
        recommendations: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['security', 'testing', `iteration-${args.iteration || 1}`]
}));

// =====================================================================
// Phase 4b — Security Fix Iteration
// =====================================================================

const securityFixIteration = defineTask('security-fix-iteration', (args, taskCtx) => ({
  kind: 'agent',
  title: `Fix remaining security issues (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior security engineer',
      task: `Fix the remaining security issues found in the re-test of the FPL Picker application.

PROJECT: ${PROJECT}
ITERATION: ${args.iteration}
CURRENT SCORE: ${args.currentScore}
TARGET SCORE: ${args.targetScore}

REMAINING ISSUES TO FIX:
${JSON.stringify(args.remainingIssues, null, 2)}

RECOMMENDATIONS:
${JSON.stringify(args.recommendations, null, 2)}

For each remaining issue:
1. Read the relevant file(s)
2. Make the necessary fix
3. Verify the fix locally (syntax check, import check)

After fixes, if any deployment is needed:
- Frontend: cd "${PROJECT}/frontend" && npm run build && cd "${PROJECT}" && firebase deploy --only hosting
- Firestore rules: cd "${PROJECT}" && firebase deploy --only firestore:rules --project finance-categorizer-fbbb1
- Backend: Note what needs redeployment

Return JSON: {
  fixesApplied: string[],
  filesModified: string[],
  deploymentsNeeded: string[],
  deployed: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read files before editing',
        'Make targeted fixes only',
        'Deploy if possible',
        'Actually run commands'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success'],
      properties: {
        success: { type: 'boolean' },
        fixesApplied: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['security', 'fix', `iteration-${args.iteration}`]
}));

// =====================================================================
// Phase 5 — Functionality Testing
// =====================================================================

const functionalityTest = defineTask('functionality-test', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify all app functionality works after security changes',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: `Verify that all major functionality of the FPL Picker app still works after security hardening.

PROJECT: ${PROJECT}

TEST THE FOLLOWING:

1. FRONTEND BUILD:
   cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
   cd "${PROJECT}/frontend" && npm run build 2>&1

2. BACKEND IMPORTS:
   cd "${PROJECT}/backend" && python -c "from app.main import app; print('Backend OK')" 2>&1

3. API ENDPOINTS (test against production):
   Find the working backend URL (try both):
   - https://fpl-picker-new-567427318686.us-east1.run.app/api/health
   - https://fpl-picker-backend-567427318686.us-east1.run.app/api/health

   Then test:
   a. GET /api/health → should return 200
   b. GET /api/data/players?limit=5 → should return 200 with players
   c. GET /api/data/teams → should return 200 with teams
   d. GET /api/data/fixtures → should return 200 with fixtures
   e. GET /api/data/gameweeks/current → should return 200 with current GW
   f. POST /api/optimize with minimal payload → should return 200 or 422 (not 500)

4. FRONTEND DEPLOYMENT:
   curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-app.web.app/ → should be 200
   curl -s -o /dev/null -w "%{http_code}" https://fpl-picker-app.web.app/optimizer → should be 200

5. FIRESTORE ACCESS:
   Test that Firestore reads still work (the app needs to be able to read teams):
   curl -s "https://firestore.googleapis.com/v1/projects/finance-categorizer-fbbb1/databases/(default)/documents/teams?pageSize=1" | head -5

Return JSON: {
  frontendTypeCheck: boolean,
  frontendBuild: boolean,
  backendImports: boolean,
  apiHealth: boolean,
  apiPlayers: boolean,
  apiTeams: boolean,
  apiFixtures: boolean,
  apiGameweek: boolean,
  apiOptimize: boolean,
  frontendLive: boolean,
  firestoreAccess: boolean,
  allPassed: boolean,
  failures: string[],
  success: boolean
}`,
      context: {},
      instructions: [
        'Actually run all test commands',
        'Report exact HTTP status codes',
        'If something fails, note the error message',
        'Test against production URLs'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success', 'allPassed'],
      properties: {
        success: { type: 'boolean' },
        allPassed: { type: 'boolean' },
        failures: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['testing', 'functionality']
}));

// =====================================================================
// Phase 6 — Usability Testing & Scoring (Convergence Loop)
// =====================================================================

const usabilityTest = defineTask('usability-test', (args, taskCtx) => ({
  kind: 'agent',
  title: `Usability assessment (iteration ${args.iteration || 1})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior UX engineer and usability expert',
      task: `Conduct a comprehensive usability assessment of the FPL Picker application.
Score across multiple dimensions to calculate an overall usability score (0-100).

PROJECT: ${PROJECT}
ITERATION: ${args.iteration || 1}
PREVIOUS SCORE: ${args.previousScore || 'N/A'}
PREVIOUS ISSUES: ${args.previousIssues ? JSON.stringify(args.previousIssues) : 'N/A'}

READ THESE FILES:
- ${PROJECT}/frontend/src/app/optimizer/page.tsx (main optimizer page)
- ${PROJECT}/frontend/src/app/page.tsx (dashboard)
- ${PROJECT}/frontend/src/app/layout.tsx (root layout)
- ${PROJECT}/frontend/src/components/Navigation.tsx
- ${PROJECT}/frontend/src/components/PitchView.tsx
- ${PROJECT}/frontend/src/components/SavedTeams.tsx
- ${PROJECT}/frontend/src/components/PlayerCard.tsx
- ${PROJECT}/frontend/src/components/Toast.tsx
- ${PROJECT}/frontend/src/components/ErrorState.tsx
- ${PROJECT}/frontend/src/components/ErrorBoundary.tsx
- ${PROJECT}/frontend/src/components/Skeleton.tsx
- ${PROJECT}/frontend/src/components/EmptyState.tsx

ALSO CHECK PRODUCTION:
- curl -s https://fpl-picker-app.web.app/ | head -50
- curl -s https://fpl-picker-app.web.app/optimizer | head -50

SCORE THESE DIMENSIONS:

1. LOADING STATES & FEEDBACK (weight 15):
   - Are there proper loading skeletons/spinners for data fetching? (check Skeleton.tsx usage)
   - Do mutations show loading state (import team, save team, optimize)?
   - Are toast notifications used for success/error feedback? (check Toast.tsx usage)
   Score: 0-15

2. ERROR HANDLING (weight 15):
   - Does the app have proper error boundaries? (check ErrorBoundary.tsx)
   - Are API errors shown to the user with helpful messages? (check ErrorState.tsx)
   - Do forms validate input before submission?
   - Are empty states handled properly? (check EmptyState.tsx)
   Score: 0-15

3. NAVIGATION & INFORMATION ARCHITECTURE (weight 15):
   - Is navigation clear and intuitive? (check Navigation.tsx)
   - Can users find all features easily?
   - Is the page structure logical (optimizer page layout)?
   - Are action buttons clear and well-placed?
   Score: 0-15

4. VISUAL DESIGN & CONSISTENCY (weight 15):
   - Is Tailwind CSS used consistently?
   - Are colors, spacing, and typography consistent?
   - Do components follow a consistent design language?
   - Is the pitch view (PitchView.tsx) visually clear?
   Score: 0-15

5. RESPONSIVENESS & MOBILE (weight 10):
   - Are responsive breakpoints used (check for sm:, md:, lg: Tailwind classes)?
   - Does the layout adapt for mobile?
   - Are touch targets appropriately sized?
   Score: 0-10

6. ACCESSIBILITY (weight 10):
   - Are aria labels used where needed?
   - Is keyboard navigation supported?
   - Is color contrast sufficient?
   - Are form inputs properly labeled?
   Score: 0-10

7. DATA PRESENTATION (weight 10):
   - Are player stats clearly presented?
   - Is the optimization result easy to understand?
   - Are fixtures and predictions readable?
   Score: 0-10

8. USER FLOW EFFICIENCY (weight 10):
   - Can users complete the main flow (import → optimize → save) efficiently?
   - Are there unnecessary steps?
   - Are defaults sensible?
   - Is the import section at the bottom of the page accessible?
   Score: 0-10

SCORING:
- Add up points from each dimension (max 100)
- Record dimension-level scores
- List specific usability issues found
- Provide actionable recommendations with file paths and line numbers

Return JSON: {
  overallScore: number (0-100),
  dimensions: [
    { name: string, score: number, maxScore: number, issues: string[], recommendations: string[] }
  ],
  topIssues: string[],
  topRecommendations: string[],
  success: boolean
}`,
      context: {},
      instructions: [
        'Read ALL component files thoroughly',
        'Be critical but fair — score based on actual code quality',
        'Provide specific file paths and line numbers for issues',
        'Focus on real usability problems users would encounter',
        'Check production with curl to verify live behavior'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore', 'dimensions', 'success'],
      properties: {
        overallScore: { type: 'number' },
        success: { type: 'boolean' },
        dimensions: { type: 'array' },
        topIssues: { type: 'array', items: { type: 'string' } },
        topRecommendations: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['usability', 'testing', `iteration-${args.iteration || 1}`]
}));

// =====================================================================
// Phase 6b — Usability Fix Iteration
// =====================================================================

const usabilityFixIteration = defineTask('usability-fix-iteration', (args, taskCtx) => ({
  kind: 'agent',
  title: `Fix usability issues (iteration ${args.iteration})`,
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Senior frontend UX developer',
      task: `Fix the usability issues found in the FPL Picker application to improve the score.

PROJECT: ${PROJECT}
ITERATION: ${args.iteration}
CURRENT SCORE: ${args.currentScore}
TARGET SCORE: ${args.targetScore}

TOP ISSUES TO FIX:
${JSON.stringify(args.topIssues, null, 2)}

TOP RECOMMENDATIONS:
${JSON.stringify(args.topRecommendations, null, 2)}

DIMENSION SCORES:
${JSON.stringify(args.dimensions, null, 2)}

PRIORITIES:
1. Fix the dimensions with the biggest gap between current and max score
2. Focus on issues that will have the most user impact
3. Add missing loading states, error handling, accessibility attributes
4. Improve navigation clarity and action button placement
5. Add responsive design improvements where missing

CONSTRAINTS:
- Do NOT remove existing functionality
- Keep changes focused on UX improvements
- Use existing Tailwind CSS classes and design patterns
- Test with: cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1

After fixes:
cd "${PROJECT}/frontend" && npx tsc --noEmit 2>&1
cd "${PROJECT}/frontend" && npm run build 2>&1

If build passes, deploy:
cd "${PROJECT}" && firebase deploy --only hosting 2>&1

Return JSON: {
  fixesApplied: string[],
  filesModified: string[],
  dimensionsImproved: string[],
  typeCheckPass: boolean,
  buildPass: boolean,
  deployed: boolean,
  success: boolean
}`,
      context: {},
      instructions: [
        'Read files before editing',
        'Make targeted UX improvements',
        'Test TypeScript after changes',
        'Build and deploy if passes',
        'Actually edit files'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['success'],
      properties: {
        success: { type: 'boolean' },
        fixesApplied: { type: 'array', items: { type: 'string' } },
        deployed: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['usability', 'fix', `iteration-${args.iteration}`]
}));

// =====================================================================
// Process Orchestration
// =====================================================================

export async function process(inputs, ctx) {
  const {
    targetSecurity = 90,
    targetUsability = 95,
    maxIterations = 3
  } = inputs;

  // ── Phase 1 & 2: Parallel Security Hardening ──────────────────────
  const [backendResult, frontendResult] = await ctx.parallel.all([
    () => ctx.task(backendSecurityHardening, {}),
    () => ctx.task(frontendSecurityHardening, {})
  ]);

  // ── Phase 3: Build & Deploy ───────────────────────────────────────
  await ctx.breakpoint({
    question: `Security hardening complete. Backend: ${backendResult?.success ? 'OK' : 'ISSUES'}. Frontend: ${frontendResult?.success ? 'OK' : 'ISSUES'}. Deploy to production?`,
    title: 'Security Hardening Complete — Deploy?',
    context: { backendResult, frontendResult }
  });

  const deployResult = await ctx.task(buildAndDeploy, {});

  // ── Phase 4: Security Convergence Loop ────────────────────────────
  let securityIteration = 0;
  let securityScore = 0;
  let securityIssues = [];
  let securityRecommendations = [];

  while (securityIteration < maxIterations) {
    securityIteration++;

    const testResult = await ctx.task(securityTest, {
      iteration: securityIteration,
      previousScore: securityScore,
      previousIssues: securityIssues
    });

    securityScore = testResult?.overallScore || 0;
    securityIssues = testResult?.remainingIssues || [];
    securityRecommendations = testResult?.recommendations || [];

    if (securityScore >= targetSecurity) {
      break;
    }

    if (securityIteration < maxIterations) {
      await ctx.breakpoint({
        question: `Security score: ${securityScore}/${targetSecurity}. ${securityIssues.length} issues remain. Fix and re-test (iteration ${securityIteration + 1})?`,
        title: `Security Iteration ${securityIteration} — Score ${securityScore}`,
        context: { securityScore, securityIssues, securityRecommendations }
      });

      await ctx.task(securityFixIteration, {
        iteration: securityIteration + 1,
        currentScore: securityScore,
        targetScore: targetSecurity,
        remainingIssues: securityIssues,
        recommendations: securityRecommendations
      });
    }
  }

  // ── Phase 5: Functionality Test ───────────────────────────────────
  const funcResult = await ctx.task(functionalityTest, {});

  if (!funcResult?.allPassed) {
    await ctx.breakpoint({
      question: `Functionality test had failures: ${JSON.stringify(funcResult?.failures || [])}. Review and continue to usability testing?`,
      title: 'Functionality Test Results',
      context: { funcResult }
    });
  }

  // ── Phase 6: Usability Convergence Loop ───────────────────────────
  let usabilityIteration = 0;
  let usabilityScore = 0;
  let usabilityIssues = [];
  let usabilityRecommendations = [];
  let usabilityDimensions = [];

  while (usabilityIteration < maxIterations) {
    usabilityIteration++;

    const testResult = await ctx.task(usabilityTest, {
      iteration: usabilityIteration,
      previousScore: usabilityScore,
      previousIssues: usabilityIssues
    });

    usabilityScore = testResult?.overallScore || 0;
    usabilityIssues = testResult?.topIssues || [];
    usabilityRecommendations = testResult?.topRecommendations || [];
    usabilityDimensions = testResult?.dimensions || [];

    if (usabilityScore >= targetUsability) {
      break;
    }

    if (usabilityIteration < maxIterations) {
      await ctx.breakpoint({
        question: `Usability score: ${usabilityScore}/${targetUsability}. ${usabilityIssues.length} issues remain. Fix and re-test (iteration ${usabilityIteration + 1})?`,
        title: `Usability Iteration ${usabilityIteration} — Score ${usabilityScore}`,
        context: { usabilityScore, usabilityIssues, usabilityDimensions }
      });

      await ctx.task(usabilityFixIteration, {
        iteration: usabilityIteration + 1,
        currentScore: usabilityScore,
        targetScore: targetUsability,
        topIssues: usabilityIssues,
        topRecommendations: usabilityRecommendations,
        dimensions: usabilityDimensions
      });
    }
  }

  // ── Final Summary ─────────────────────────────────────────────────
  return {
    success: securityScore >= targetSecurity && usabilityScore >= targetUsability,
    securityScore,
    securityTarget: targetSecurity,
    securityIterations: securityIteration,
    usabilityScore,
    usabilityTarget: targetUsability,
    usabilityIterations: usabilityIteration,
    functionalityPassed: funcResult?.allPassed || false,
    deployResult
  };
}
