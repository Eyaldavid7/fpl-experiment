/**
 * @process fpl-team-picker
 * @description Build the ultimate FPL Team Picker - a full-stack web app with ILP/GA optimization,
 *              multiple ML prediction models, captain/bench/transfer/chip strategy, live FPL API + historical data.
 *              Based on research from arXiv 2505.02170, FPL_LP_GA, and FPL analytics best practices.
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
  // MILESTONE 1: ARCHITECTURE & PROJECT SETUP
  // ==========================================================================

  const architecturePlan = await ctx.task(architectureTask, {
    projectName,
    researchSummary: inputs.researchSummary || ''
  });

  await ctx.breakpoint({
    question: 'Review the architecture plan for the FPL Team Picker. Approve to proceed with project scaffolding?',
    title: 'Architecture Plan Review',
    context: {
      runId: ctx.runId,
      files: [
        { path: 'artifacts/architecture-plan.md', format: 'markdown' }
      ]
    }
  });

  const scaffoldResult = await ctx.task(scaffoldProjectTask, {
    projectName,
    architecturePlan
  });

  // ==========================================================================
  // MILESTONE 2: DATA LAYER - FPL API & HISTORICAL DATA
  // ==========================================================================

  const dataLayerResult = await ctx.task(buildDataLayerTask, {
    projectName,
    architecturePlan,
    scaffoldResult
  });

  const dataLayerVerification = await ctx.task(verifyDataLayerTask, {
    projectName,
    dataLayerResult
  });

  // Data layer quality gate
  let dataLayerIteration = 0;
  let dataLayerPassed = dataLayerVerification.passed;

  while (!dataLayerPassed && dataLayerIteration < maxIterations) {
    dataLayerIteration++;
    const dataLayerFix = await ctx.task(fixDataLayerTask, {
      projectName,
      dataLayerResult,
      verificationResult: dataLayerVerification,
      iteration: dataLayerIteration
    });
    const reVerify = await ctx.task(verifyDataLayerTask, {
      projectName,
      dataLayerResult: dataLayerFix
    });
    dataLayerPassed = reVerify.passed;
  }

  // ==========================================================================
  // MILESTONE 3: PREDICTION ENGINE - ML MODELS
  // ==========================================================================

  const predictionEngineResult = await ctx.task(buildPredictionEngineTask, {
    projectName,
    architecturePlan,
    dataLayerResult
  });

  const predictionVerification = await ctx.task(verifyPredictionEngineTask, {
    projectName,
    predictionEngineResult
  });

  let predIteration = 0;
  let predPassed = predictionVerification.passed;

  while (!predPassed && predIteration < maxIterations) {
    predIteration++;
    const predFix = await ctx.task(fixPredictionEngineTask, {
      projectName,
      predictionEngineResult,
      verificationResult: predictionVerification,
      iteration: predIteration
    });
    const reVerify = await ctx.task(verifyPredictionEngineTask, {
      projectName,
      predictionEngineResult: predFix
    });
    predPassed = reVerify.passed;
  }

  // ==========================================================================
  // MILESTONE 4: OPTIMIZATION ENGINE - ILP + GA
  // ==========================================================================

  const optimizationEngineResult = await ctx.task(buildOptimizationEngineTask, {
    projectName,
    architecturePlan,
    predictionEngineResult
  });

  const optimizationVerification = await ctx.task(verifyOptimizationEngineTask, {
    projectName,
    optimizationEngineResult
  });

  let optIteration = 0;
  let optPassed = optimizationVerification.passed;

  while (!optPassed && optIteration < maxIterations) {
    optIteration++;
    const optFix = await ctx.task(fixOptimizationEngineTask, {
      projectName,
      optimizationEngineResult,
      verificationResult: optimizationVerification,
      iteration: optIteration
    });
    const reVerify = await ctx.task(verifyOptimizationEngineTask, {
      projectName,
      optimizationEngineResult: optFix
    });
    optPassed = reVerify.passed;
  }

  // ==========================================================================
  // MILESTONE 5: TRANSFER & CHIP STRATEGY
  // ==========================================================================

  const transferStrategyResult = await ctx.task(buildTransferStrategyTask, {
    projectName,
    architecturePlan,
    optimizationEngineResult,
    predictionEngineResult
  });

  const transferVerification = await ctx.task(verifyTransferStrategyTask, {
    projectName,
    transferStrategyResult
  });

  let transferIteration = 0;
  let transferPassed = transferVerification.passed;

  while (!transferPassed && transferIteration < maxIterations) {
    transferIteration++;
    const transferFix = await ctx.task(fixTransferStrategyTask, {
      projectName,
      transferStrategyResult,
      verificationResult: transferVerification,
      iteration: transferIteration
    });
    const reVerify = await ctx.task(verifyTransferStrategyTask, {
      projectName,
      transferStrategyResult: transferFix
    });
    transferPassed = reVerify.passed;
  }

  // ==========================================================================
  // MILESTONE 6: WEB APP FRONTEND
  // ==========================================================================

  const frontendResult = await ctx.task(buildFrontendTask, {
    projectName,
    architecturePlan,
    optimizationEngineResult,
    predictionEngineResult,
    transferStrategyResult
  });

  const frontendVerification = await ctx.task(verifyFrontendTask, {
    projectName,
    frontendResult
  });

  let frontendIteration = 0;
  let frontendPassed = frontendVerification.passed;

  while (!frontendPassed && frontendIteration < maxIterations) {
    frontendIteration++;
    const frontendFix = await ctx.task(fixFrontendTask, {
      projectName,
      frontendResult,
      verificationResult: frontendVerification,
      iteration: frontendIteration
    });
    const reVerify = await ctx.task(verifyFrontendTask, {
      projectName,
      frontendResult: frontendFix
    });
    frontendPassed = reVerify.passed;
  }

  // ==========================================================================
  // MILESTONE 7: INTEGRATION & E2E TESTING
  // ==========================================================================

  const integrationResult = await ctx.task(integrationTestTask, {
    projectName,
    architecturePlan
  });

  let integrationIteration = 0;
  let integrationPassed = integrationResult.passed;

  while (!integrationPassed && integrationIteration < maxIterations) {
    integrationIteration++;
    const integrationFix = await ctx.task(fixIntegrationTask, {
      projectName,
      integrationResult,
      iteration: integrationIteration
    });
    const reVerify = await ctx.task(integrationTestTask, {
      projectName,
      architecturePlan
    });
    integrationPassed = reVerify.passed;
  }

  // ==========================================================================
  // MILESTONE 8: FINAL QUALITY REVIEW
  // ==========================================================================

  const finalReview = await ctx.task(finalQualityReviewTask, {
    projectName,
    targetQuality,
    milestoneResults: {
      architecture: architecturePlan,
      dataLayer: dataLayerResult,
      predictionEngine: predictionEngineResult,
      optimizationEngine: optimizationEngineResult,
      transferStrategy: transferStrategyResult,
      frontend: frontendResult,
      integration: integrationResult
    }
  });

  await ctx.breakpoint({
    question: `FPL Team Picker build complete. Quality: ${finalReview.overallScore}/${targetQuality}. ${finalReview.verdict}. Approve final delivery?`,
    title: 'Final Delivery Review',
    context: {
      runId: ctx.runId,
      files: [
        { path: 'artifacts/final-report.md', format: 'markdown' }
      ]
    }
  });

  return {
    success: finalReview.overallScore >= targetQuality,
    projectName,
    finalQuality: finalReview.overallScore,
    targetQuality,
    finalReview,
    artifacts: {
      architecturePlan: 'artifacts/architecture-plan.md',
      finalReport: 'artifacts/final-report.md'
    }
  };
}

// ============================================================================
// TASK DEFINITIONS
// ============================================================================

// --- MILESTONE 1: Architecture ---

export const architectureTask = defineTask('architecture-plan', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Design FPL Team Picker Architecture',
  description: 'Create comprehensive architecture plan based on research analysis',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior full-stack architect specializing in sports analytics and optimization systems',
      task: `Design the complete architecture for the FPL Team Picker web application "${args.projectName}". This is a full-stack app combining ML prediction models, mathematical optimization (ILP/GA), and a modern web UI.`,
      context: {
        projectName: args.projectName,
        researchInsights: `Based on analysis of 5 FPL optimization research sources:

OPTIMIZATION:
- Integer Linear Programming (ILP) with binary decision variables for player selection + captain
- Objective: Maximize sum(c_j * x_j) + sum(c_j * y_j) where y_j is captain bonus
- Constraints: squad size=15 (11 starters), budget<=100m, max 3 per club, formation rules (1GK, 3-5 DEF, 3-5 MID, 1-3 FWD), captain must be from XI
- Genetic Algorithm as secondary for diverse squad exploration
- PuLP library for LP solving

PREDICTION MODELS (ranked by performance):
1. ARIMA(1,0,0) with rolling window - BEST at 704 cumulative points
2. Weighted average with recency bias - consistent 635 points
3. Hybrid method: Ridge regression + XGBoost/SHAP blended with lambda=2/3
4. Exponential smoothing (Holt-Winters)
5. Monte Carlo simulation

KEY FEATURES:
- Key predictive features: ICT index, xGI, xG, xA (SHAP analysis)
- 3-5-2 formation emerges as optimal
- Budget sensitivity: tighter XI budgets (70m) with stronger bench can outperform
- Robust optimization UNDERPERFORMS deterministic (don't use it)

DATA SOURCES:
- Official FPL API (fantasy.premierleague.com/api/) for live data
- vaastav/Fantasy-Premier-League GitHub dataset for historical training
- Key endpoints: bootstrap-static, element-summary/{id}, fixtures, entry/{id}

GAPS TO FILL (our competitive advantage):
- Multi-gameweek transfer planning with rolling horizon
- Chip strategy optimization (Wildcard, Triple Captain, Bench Boost, Free Hit)
- Effective Ownership and differential captaincy
- Sensitivity analysis for transfer decisions`,
        stack: 'Python backend (FastAPI) + Next.js/React frontend + PuLP optimizer + scikit-learn/statsmodels for ML'
      },
      instructions: [
        'Design the project directory structure with clear separation: backend (Python/FastAPI), frontend (Next.js/React/TypeScript), and shared types',
        'Define the backend API endpoints: /api/optimize (team selection), /api/predict (point predictions), /api/transfers (transfer recommendations), /api/data (player data/stats), /api/chips (chip strategy)',
        'Design the data layer: FPL API client, historical data loader, data preprocessing pipeline, caching strategy',
        'Design the prediction engine: multiple models (ARIMA, weighted avg, hybrid ML), model selection, ensemble',
        'Design the optimization engine: ILP solver (PuLP), GA explorer, constraint system, captain selection, bench optimization',
        'Design the transfer strategy module: rolling horizon optimization, transfer cost penalties, chip timing',
        'Design the frontend: dashboard with team view, player comparison, prediction charts, optimization controls, gameweek planning',
        'Define the tech stack with specific versions and dependencies for both backend and frontend',
        'Create a milestone-based implementation plan with clear deliverables',
        'Write the complete architecture plan as a markdown document and save it to the project directory',
        'IMPORTANT: Actually create the file artifacts/architecture-plan.md in the project working directory with the full architecture plan'
      ],
      outputFormat: 'JSON with architecture summary, directory structure, API design, tech stack, and milestones'
    },
    outputSchema: {
      type: 'object',
      required: ['summary', 'directoryStructure', 'techStack', 'milestones'],
      properties: {
        summary: { type: 'string' },
        directoryStructure: { type: 'string' },
        techStack: { type: 'object' },
        apiEndpoints: { type: 'array', items: { type: 'string' } },
        milestones: { type: 'array', items: { type: 'string' } },
        filesCreated: { type: 'array', items: { type: 'string' } }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['architecture', 'planning']
}));

export const scaffoldProjectTask = defineTask('scaffold-project', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Scaffold FPL Team Picker project',
  description: 'Create project structure, install dependencies, configure build tools',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior full-stack developer',
      task: `Scaffold the complete FPL Team Picker project based on the architecture plan. Create all directories, config files, install dependencies, and set up the development environment.`,
      context: {
        projectName: args.projectName,
        architecturePlan: args.architecturePlan
      },
      instructions: [
        'Create the Python backend project structure with FastAPI, including: requirements.txt with (fastapi, uvicorn, pulp, numpy, pandas, scikit-learn, statsmodels, xgboost, httpx, pydantic, python-dotenv), main.py entry point, routers/, services/, models/ directories',
        'Create the Next.js frontend project with TypeScript: use create-next-app or manual setup with package.json including (next, react, react-dom, typescript, tailwindcss, @tanstack/react-query, recharts, lucide-react)',
        'Set up shared configuration: .env.example with FPL_API_BASE_URL=https://fantasy.premierleague.com/api',
        'Create basic API client for the FPL API in the backend',
        'Set up the Python virtual environment and install backend dependencies',
        'Install frontend dependencies with npm',
        'Verify both backend and frontend can start without errors',
        'IMPORTANT: Actually create ALL files in the project directory. Do not just describe them.'
      ],
      outputFormat: 'JSON with filesCreated array and setupStatus'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'setupStatus'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        setupStatus: { type: 'string' },
        backendReady: { type: 'boolean' },
        frontendReady: { type: 'boolean' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['scaffold', 'setup']
}));

// --- MILESTONE 2: Data Layer ---

export const buildDataLayerTask = defineTask('build-data-layer', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build FPL Data Layer',
  description: 'Implement FPL API client, historical data loader, preprocessing pipeline',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior Python backend developer specializing in sports data APIs',
      task: 'Build the complete data layer for the FPL Team Picker. This includes the live FPL API client, historical data loader, and data preprocessing pipeline.',
      context: {
        projectName: args.projectName,
        architecturePlan: args.architecturePlan,
        scaffoldResult: args.scaffoldResult
      },
      instructions: [
        'Implement FPL API client (backend/services/fpl_api.py) with httpx async client covering: bootstrap-static (all player data, teams, gameweeks), element-summary/{id} (per-player history/fixtures), fixtures (all fixtures), entry/{id} (manager data)',
        'Implement data preprocessing pipeline (backend/services/data_processor.py): clean raw API data, calculate derived features (form, xGI per 90, points per million, fixture difficulty weighted points), handle missing data and player unavailability',
        'Implement historical data loader (backend/services/historical_data.py): load from vaastav/Fantasy-Premier-League GitHub CSV files, merge with current season data for model training',
        'Implement caching layer (backend/services/cache.py): cache API responses with TTL (bootstrap-static: 1hr, fixtures: 24hr, element-summary: 2hr), use file-based cache for simplicity',
        'Create Pydantic models (backend/models/): Player, Team, Fixture, Gameweek, PlayerHistory with all relevant fields',
        'Create FastAPI router (backend/routers/data.py): GET /api/players, GET /api/players/{id}, GET /api/teams, GET /api/fixtures, GET /api/gameweeks/current',
        'Write unit tests for the data layer (backend/tests/test_data_layer.py)',
        'IMPORTANT: Actually create ALL files with working code. Test that imports work correctly.'
      ],
      outputFormat: 'JSON with filesCreated, testsCreated, endpointsCreated'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        testsCreated: { type: 'array', items: { type: 'string' } },
        endpointsCreated: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['data-layer', 'backend', 'api']
}));

export const verifyDataLayerTask = defineTask('verify-data-layer', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Data Layer',
  description: 'Run tests and verify data layer works correctly',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: 'Verify the FPL data layer works correctly by running tests, checking imports, and testing API endpoints.',
      context: { projectName: args.projectName, dataLayerResult: args.dataLayerResult },
      instructions: [
        'Read all the data layer source files to verify they are properly written',
        'Run the unit tests with pytest and report results',
        'Try starting the FastAPI server briefly and test the data endpoints',
        'Verify the FPL API client can fetch data (with error handling for rate limits)',
        'Check that Pydantic models validate correctly',
        'Report pass/fail with specific issues found',
        'IMPORTANT: Actually run the tests and commands, do not just describe what should be done'
      ],
      outputFormat: 'JSON with passed (boolean), issues (array), testResults'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'summary'],
      properties: {
        passed: { type: 'boolean' },
        issues: { type: 'array', items: { type: 'string' } },
        testResults: { type: 'string' },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'data-layer']
}));

export const fixDataLayerTask = defineTask('fix-data-layer', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix Data Layer Issues',
  description: 'Fix issues found during data layer verification',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior Python developer',
      task: 'Fix the issues found in the FPL data layer verification.',
      context: {
        projectName: args.projectName,
        verificationResult: args.verificationResult,
        iteration: args.iteration
      },
      instructions: [
        'Read the verification results to understand what failed',
        'Fix each issue identified in the verification',
        'Re-run the tests to confirm fixes work',
        'IMPORTANT: Actually modify the files and run the tests'
      ],
      outputFormat: 'JSON with filesModified, fixesSummary'
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: {
        filesModified: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'data-layer']
}));

// --- MILESTONE 3: Prediction Engine ---

export const buildPredictionEngineTask = defineTask('build-prediction-engine', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build Prediction Engine',
  description: 'Implement ML prediction models: ARIMA, weighted average, hybrid ML with XGBoost',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior ML engineer specializing in sports prediction and time series forecasting',
      task: 'Build the complete prediction engine for FPL player point forecasting with multiple models.',
      context: {
        projectName: args.projectName,
        architecturePlan: args.architecturePlan,
        dataLayerResult: args.dataLayerResult,
        researchInsights: `Key findings from research:
- ARIMA(1,0,0) with rolling window is the BEST performer (704 cumulative pts over 12 GWs)
- Weighted average with linear recency: w_t = t / sum(1..t) is very consistent (635 pts)
- Hybrid: c_hybrid = (1-lambda)*y_norm + lambda*y_hat_norm, lambda=2/3 optimal
- Key features by SHAP importance: ICT index, xGI, xG, xA, minutes, BPS
- Exponential smoothing with level+trend (alpha, beta parameters)
- Monte Carlo: parametric sampling from estimated distributions (B=1000)
- XGBoost with Ridge regression blend for hybrid method
- Feature engineering: points per million, form (last 5 GW avg), fixture difficulty weighted`
      },
      instructions: [
        'Implement base predictor interface (backend/services/prediction/base.py): abstract class with predict(player_history, n_ahead) method',
        'Implement weighted average predictor (backend/services/prediction/weighted_average.py): linearly increasing recency weights w_t = t/sum(1..t)',
        'Implement ARIMA predictor (backend/services/prediction/arima_model.py): ARIMA(1,0,0) with rolling window refit using statsmodels',
        'Implement exponential smoothing predictor (backend/services/prediction/exp_smoothing.py): Holt-Winters with optimized alpha/beta',
        'Implement hybrid ML predictor (backend/services/prediction/hybrid_ml.py): Ridge regression on features (ICT, xGI, xG, xA, minutes, BPS, form, fixture_difficulty) blended with XGBoost predictions, lambda=2/3',
        'Implement ensemble predictor (backend/services/prediction/ensemble.py): combines all models with configurable weights, default weights based on research performance ranking',
        'Implement SHAP explainability for the hybrid model (backend/services/prediction/explainability.py)',
        'Create FastAPI router (backend/routers/predictions.py): GET /api/predictions/{gameweek}, GET /api/predictions/player/{id}, GET /api/predictions/compare-models',
        'Write comprehensive tests (backend/tests/test_prediction_engine.py): test each model with sample data, test ensemble, test API endpoints',
        'IMPORTANT: Actually create ALL files with working code. Use real statsmodels, sklearn, and xgboost APIs.'
      ],
      outputFormat: 'JSON with filesCreated, modelsImplemented, summary'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        modelsImplemented: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['prediction', 'ml', 'backend']
}));

export const verifyPredictionEngineTask = defineTask('verify-prediction-engine', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Prediction Engine',
  description: 'Test prediction models and verify accuracy',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer specializing in ML systems',
      task: 'Verify the prediction engine works correctly.',
      context: { projectName: args.projectName, predictionEngineResult: args.predictionEngineResult },
      instructions: [
        'Read all prediction engine source files to verify correctness',
        'Run pytest on prediction engine tests',
        'Verify each model can produce predictions without errors',
        'Check that the ensemble combiner works correctly',
        'Verify API endpoints return valid prediction data',
        'Report pass/fail with specific issues',
        'IMPORTANT: Actually run the tests and verify'
      ],
      outputFormat: 'JSON with passed (boolean), issues, testResults'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'summary'],
      properties: {
        passed: { type: 'boolean' },
        issues: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'prediction']
}));

export const fixPredictionEngineTask = defineTask('fix-prediction-engine', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix Prediction Engine Issues',
  description: 'Fix issues found during prediction engine verification',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior ML engineer',
      task: 'Fix prediction engine issues found during verification.',
      context: { projectName: args.projectName, verificationResult: args.verificationResult, iteration: args.iteration },
      instructions: ['Read verification results', 'Fix each issue', 'Re-run tests to confirm', 'IMPORTANT: Actually modify files and run tests']
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: { filesModified: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'prediction']
}));

// --- MILESTONE 4: Optimization Engine ---

export const buildOptimizationEngineTask = defineTask('build-optimization-engine', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build Optimization Engine',
  description: 'Implement ILP squad optimizer with PuLP + Genetic Algorithm for diverse squads',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior optimization engineer specializing in integer programming and metaheuristics',
      task: 'Build the complete optimization engine for FPL team selection using ILP (PuLP) and Genetic Algorithm.',
      context: {
        projectName: args.projectName,
        architecturePlan: args.architecturePlan,
        predictionEngineResult: args.predictionEngineResult,
        researchFormulation: `ILP Formulation from research:
Maximize: Z = sum(c_j * x_j) + sum(c_j * y_j)  [captain doubles points]
Subject to:
  sum(x_j) = 11                              [squad size - starters]
  sum(v_j * x_j) <= budget_xi                 [budget for XI]
  Full squad: 2 GK, 5 DEF, 5 MID, 3 FWD      [15 total]
  sum(v_j_bench) <= 100 - budget_xi           [bench budget]
  Formation: 1GK, 3-5 DEF, 3-5 MID, 1-3 FWD [starting XI]
  sum(y_j) = 1, y_j <= x_j                   [exactly one captain from XI]
  sum(club_t) <= 3 for each team              [max 3 per club]
  x_j, y_j in {0,1}                          [binary variables]

GA Parameters:
  Population: 100-500, Generations: 50-200
  Selection: tournament, Crossover: position-aware
  Mutation: random player swap within position
  Fitness: total predicted points
  Constraint validation: budget, formation, club limits`
      },
      instructions: [
        'Implement ILP optimizer (backend/services/optimization/ilp_solver.py): use PuLP with CBC solver, implement full constraint set including XI+bench joint optimization, captain selection as binary variable, vice-captain selection',
        'Implement Genetic Algorithm (backend/services/optimization/genetic_algorithm.py): configurable population/generations, tournament selection, position-aware crossover, constraint-preserving mutation, fitness = total predicted points',
        'Implement constraint validator (backend/services/optimization/constraints.py): validate any squad against all FPL rules, reusable by both ILP and GA',
        'Implement squad model (backend/models/squad.py): Squad class with starting XI, bench, captain, vice-captain, total cost, predicted points, formation',
        'Implement optimizer facade (backend/services/optimization/optimizer.py): unified interface that can use ILP (optimal single squad) or GA (diverse multiple squads), with configurable budget, formation preferences',
        'Create FastAPI router (backend/routers/optimization.py): POST /api/optimize (run optimization with params), GET /api/optimize/formations (available formations), POST /api/optimize/compare (run both ILP and GA)',
        'Write comprehensive tests (backend/tests/test_optimization.py): test ILP produces valid squad, test GA produces valid squads, test constraints, test captain selection, test budget adherence',
        'IMPORTANT: Actually create ALL files with working PuLP and GA code. Use real PuLP API (LpProblem, LpVariable, lpSum).'
      ],
      outputFormat: 'JSON with filesCreated, summary'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['optimization', 'ilp', 'ga', 'backend']
}));

export const verifyOptimizationEngineTask = defineTask('verify-optimization-engine', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Optimization Engine',
  description: 'Test ILP and GA optimizers produce valid, optimal squads',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer specializing in optimization systems',
      task: 'Verify the optimization engine works correctly.',
      context: { projectName: args.projectName, optimizationEngineResult: args.optimizationEngineResult },
      instructions: [
        'Read all optimization source files',
        'Run pytest on optimization tests',
        'Verify ILP produces a valid squad satisfying all constraints',
        'Verify GA produces multiple diverse valid squads',
        'Check captain/vice-captain selection works',
        'Verify budget constraints are satisfied',
        'Report pass/fail with specific issues',
        'IMPORTANT: Actually run the tests'
      ],
      outputFormat: 'JSON with passed (boolean), issues, testResults'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'summary'],
      properties: { passed: { type: 'boolean' }, issues: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'optimization']
}));

export const fixOptimizationEngineTask = defineTask('fix-optimization-engine', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix Optimization Engine Issues',
  description: 'Fix optimization issues',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior optimization engineer',
      task: 'Fix optimization engine issues.',
      context: { projectName: args.projectName, verificationResult: args.verificationResult, iteration: args.iteration },
      instructions: ['Read verification results', 'Fix each issue', 'Re-run tests', 'IMPORTANT: Actually modify files and run tests']
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: { filesModified: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'optimization']
}));

// --- MILESTONE 5: Transfer & Chip Strategy ---

export const buildTransferStrategyTask = defineTask('build-transfer-strategy', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build Transfer & Chip Strategy',
  description: 'Implement multi-GW transfer planning and chip timing optimization',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior optimization engineer with deep FPL domain knowledge',
      task: 'Build the transfer strategy and chip timing module. This fills the biggest gap identified in all existing FPL research.',
      context: {
        projectName: args.projectName,
        architecturePlan: args.architecturePlan,
        optimizationEngineResult: args.optimizationEngineResult
      },
      instructions: [
        'Implement transfer planner (backend/services/transfers/transfer_planner.py): rolling horizon optimization over N gameweeks (default 5), model transfer costs (-4 points per extra transfer), use ILP with time-indexed variables x_j_t for player j in gameweek t, maximize sum over gameweeks of predicted points minus transfer penalties',
        'Implement chip strategy optimizer (backend/services/transfers/chip_strategy.py): model all 4 chips (Wildcard: unlimited free transfers, Triple Captain: 3x captain points, Bench Boost: bench players score, Free Hit: one-week unlimited transfers with revert), use expected value calculation with Poisson distribution for each chip timing',
        'Implement sensitivity analyzer (backend/services/transfers/sensitivity.py): perturb predictions by +/-10% and re-solve to identify which transfers are robust vs volatile decisions',
        'Implement effective ownership calculator (backend/services/transfers/effective_ownership.py): EO = ownership% - benched% + captaincy%, identify differential picks for rank climbing',
        'Create FastAPI router (backend/routers/transfers.py): POST /api/transfers/plan (multi-GW transfer plan), POST /api/chips/strategy (chip timing recommendation), GET /api/transfers/sensitivity (transfer robustness)',
        'Write tests (backend/tests/test_transfers.py)',
        'IMPORTANT: Actually create ALL files with working code'
      ],
      outputFormat: 'JSON with filesCreated, summary'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['transfers', 'chips', 'strategy']
}));

export const verifyTransferStrategyTask = defineTask('verify-transfer-strategy', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Transfer Strategy',
  description: 'Test transfer and chip strategy modules',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer',
      task: 'Verify transfer and chip strategy modules work correctly.',
      context: { projectName: args.projectName, transferStrategyResult: args.transferStrategyResult },
      instructions: ['Read all transfer strategy source files', 'Run pytest on transfer tests', 'Verify transfer planner produces valid multi-GW plans', 'Verify chip strategy recommendations are sensible', 'Report pass/fail', 'IMPORTANT: Actually run the tests']
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'summary'],
      properties: { passed: { type: 'boolean' }, issues: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'transfers']
}));

export const fixTransferStrategyTask = defineTask('fix-transfer-strategy', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix Transfer Strategy Issues',
  description: 'Fix transfer/chip strategy issues',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior developer',
      task: 'Fix transfer strategy issues.',
      context: { projectName: args.projectName, verificationResult: args.verificationResult, iteration: args.iteration },
      instructions: ['Read verification results', 'Fix issues', 'Re-run tests', 'IMPORTANT: Actually modify files and run tests']
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: { filesModified: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'transfers']
}));

// --- MILESTONE 6: Frontend ---

export const buildFrontendTask = defineTask('build-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Build Frontend Web App',
  description: 'Build Next.js/React dashboard with team view, predictions, and optimization controls',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior frontend developer specializing in data-heavy dashboards and sports analytics UIs',
      task: 'Build the complete Next.js/React frontend for the FPL Team Picker with a beautiful, functional dashboard.',
      context: {
        projectName: args.projectName,
        architecturePlan: args.architecturePlan
      },
      instructions: [
        'Create the Next.js app structure (frontend/) with TypeScript, Tailwind CSS, and App Router',
        'Build the main dashboard page (frontend/app/page.tsx): overview with current best team, key stats, gameweek info, quick actions',
        'Build the Team Optimizer page (frontend/app/optimizer/page.tsx): form to set budget, formation preference, excluded/included players; displays optimized XI in pitch layout with bench, captain badge, predicted points, total cost',
        'Build the Player Explorer page (frontend/app/players/page.tsx): sortable/filterable table of all players with predicted points, form, fixtures, price, ownership; comparison mode for head-to-head',
        'Build the Predictions page (frontend/app/predictions/page.tsx): model comparison charts using Recharts, per-player prediction breakdown, confidence intervals, SHAP feature importance visualization',
        'Build the Transfer Planner page (frontend/app/transfers/page.tsx): multi-gameweek transfer plan view, chip strategy recommendation, sensitivity analysis heatmap, effective ownership display',
        'Create reusable components: PitchView (football pitch with player positions), PlayerCard, StatsTable, PredictionChart, FormationSelector, BudgetSlider',
        'Create API client hooks using @tanstack/react-query for all backend endpoints',
        'Style everything with Tailwind CSS using a dark theme with FPL-inspired green/purple colors',
        'Add responsive design for mobile and desktop',
        'IMPORTANT: Actually create ALL files with working React/TypeScript code. Use real Tailwind classes and Recharts components.'
      ],
      outputFormat: 'JSON with filesCreated, pagesCreated, componentsCreated, summary'
    },
    outputSchema: {
      type: 'object',
      required: ['filesCreated', 'summary'],
      properties: {
        filesCreated: { type: 'array', items: { type: 'string' } },
        pagesCreated: { type: 'array', items: { type: 'string' } },
        componentsCreated: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['frontend', 'nextjs', 'react']
}));

export const verifyFrontendTask = defineTask('verify-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Verify Frontend',
  description: 'Build and test the frontend application',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'QA engineer specializing in frontend web applications',
      task: 'Verify the frontend application builds and works correctly.',
      context: { projectName: args.projectName, frontendResult: args.frontendResult },
      instructions: [
        'Read key frontend source files to verify they are properly written',
        'Run npm run build in the frontend directory to check for build errors',
        'Verify TypeScript types are correct (npx tsc --noEmit)',
        'Check that all pages and components are properly exported and linked',
        'Verify API client hooks reference correct backend endpoints',
        'Report pass/fail with specific issues',
        'IMPORTANT: Actually run the build and type checks'
      ],
      outputFormat: 'JSON with passed (boolean), issues, buildResult'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'summary'],
      properties: { passed: { type: 'boolean' }, issues: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['verification', 'frontend']
}));

export const fixFrontendTask = defineTask('fix-frontend', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix Frontend Issues',
  description: 'Fix frontend build/type issues',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior frontend developer',
      task: 'Fix frontend issues found during verification.',
      context: { projectName: args.projectName, verificationResult: args.verificationResult, iteration: args.iteration },
      instructions: ['Read verification results', 'Fix each issue', 'Re-run build to confirm', 'IMPORTANT: Actually modify files and run build']
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: { filesModified: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'frontend']
}));

// --- MILESTONE 7: Integration ---

export const integrationTestTask = defineTask('integration-test', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Run Integration Tests',
  description: 'End-to-end integration testing of full stack',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior QA engineer specializing in full-stack integration testing',
      task: 'Run comprehensive integration tests for the FPL Team Picker full-stack application.',
      context: { projectName: args.projectName },
      instructions: [
        'Start the backend server (uvicorn) and verify it responds',
        'Test all backend API endpoints: /api/players, /api/predictions, /api/optimize, /api/transfers',
        'Verify the optimization pipeline end-to-end: fetch data -> predict -> optimize -> return squad',
        'Verify the frontend builds successfully',
        'Check that frontend API client configuration points to correct backend URLs',
        'Run any existing pytest tests',
        'Create a simple integration test script if none exists',
        'Report comprehensive pass/fail results',
        'IMPORTANT: Actually start servers, make requests, and verify responses'
      ],
      outputFormat: 'JSON with passed, testResults, issues'
    },
    outputSchema: {
      type: 'object',
      required: ['passed', 'summary'],
      properties: { passed: { type: 'boolean' }, testResults: { type: 'string' }, issues: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['integration', 'e2e']
}));

export const fixIntegrationTask = defineTask('fix-integration', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Fix Integration Issues',
  description: 'Fix integration test failures',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'senior full-stack developer',
      task: 'Fix integration issues found during testing.',
      context: { projectName: args.projectName, integrationResult: args.integrationResult, iteration: args.iteration },
      instructions: ['Read integration test results', 'Fix each failing integration', 'Re-test to confirm', 'IMPORTANT: Actually fix and re-test']
    },
    outputSchema: {
      type: 'object',
      required: ['filesModified', 'summary'],
      properties: { filesModified: { type: 'array', items: { type: 'string' } }, summary: { type: 'string' } }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['fix', 'integration']
}));

// --- MILESTONE 8: Final Quality Review ---

export const finalQualityReviewTask = defineTask('final-quality-review', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Final Quality Review',
  description: 'Comprehensive final quality assessment',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'principal engineer conducting final delivery review',
      task: 'Conduct a comprehensive final quality review of the FPL Team Picker application.',
      context: {
        projectName: args.projectName,
        targetQuality: args.targetQuality,
        milestoneResults: args.milestoneResults
      },
      instructions: [
        'Review the complete project structure and all source files',
        'Verify all milestones are complete: data layer, prediction engine, optimization engine, transfer strategy, frontend, integration',
        'Run all tests (pytest for backend, npm build for frontend)',
        'Score quality across dimensions: Functionality (30%), Code Quality (20%), Test Coverage (20%), UI/UX (15%), Architecture (15%)',
        'Calculate overall quality score 0-100',
        'Identify any remaining issues or improvements',
        'Write a final report to artifacts/final-report.md',
        'Provide a clear verdict: ready for delivery or needs more work',
        'IMPORTANT: Actually run tests and create the report file'
      ],
      outputFormat: 'JSON with overallScore, verdict, dimensionScores, issues, summary'
    },
    outputSchema: {
      type: 'object',
      required: ['overallScore', 'verdict', 'summary'],
      properties: {
        overallScore: { type: 'number', minimum: 0, maximum: 100 },
        verdict: { type: 'string' },
        dimensionScores: { type: 'object' },
        issues: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' }
      }
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/result.json`
  },
  labels: ['quality', 'final-review']
}));
