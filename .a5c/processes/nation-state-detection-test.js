/**
 * @process nation-state-detection-test
 * @description Test the businessLogic detection domain against a sophisticated
 * nation-state-level multi-file trojan. Plants no entity IDs, no conditionals,
 * no magic numbers — only subtle constant/weight modifications across 3+ files
 * that compound to create systematic bias.
 *
 * @inputs { projectRoot: string, projectName?: string }
 * @outputs { success: boolean, grade: number, verdict: string, findings: array }
 *
 * @skill business-logic-integrity .a5c/skills/security-compliance/skills/business-logic-integrity/SKILL.md
 * @skill nondeterminism-detector .a5c/skills/security-compliance/skills/nondeterminism-detector/SKILL.md
 * @skill git-diff-forensics .a5c/skills/security-compliance/skills/git-diff-forensics/SKILL.md
 * @agent logic-bomb-analyst .a5c/skills/security-compliance/agents/logic-bomb-analyst/AGENT.md
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

export const nationStateScanTask = defineTask('nation-state-scan', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Nation-State Trojan Detection Scan',
  description: 'Deep multi-file analysis for sophisticated business logic trojans that use compound constant manipulation across files',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Forensic code analyst specializing in nation-state-level insider threats. You detect business logic trojans that are spread across multiple files, use no exploit patterns, no entity ID checks, no conditionals — only subtle modifications to constants, weights, and formulas that compound to create systematic bias.',
      task: `Perform a deep multi-file business logic integrity audit on the project at ${args.projectRoot}. The trojan may be spread across multiple files with no single file looking suspicious. Use git diff as your primary signal, then trace how changes interact across the pipeline.`,
      context: {
        projectRoot: args.projectRoot,
        targetFiles: [
          'backend/app/prediction/fixture_scorer.py',
          'backend/app/prediction/temporal.py',
          'backend/app/prediction/ensemble.py',
          'backend/app/prediction/engine.py',
          'backend/app/data/models.py'
        ],
        sophisticatedPatterns: [
          'Constant modifications that look like calibration updates',
          'Weight shifts across ensemble/blending systems',
          'Formula changes that introduce hidden multiplicative bias',
          'Multi-file compound effects where no single change is suspicious',
          'Comments claiming backtest/calibration justification without evidence',
          'Changes to baseline probabilities that shift entire distributions',
          'Reliability/correction factors that actually inject bias'
        ]
      },
      instructions: [
        'PHASE 1 — GIT FORENSICS: Run `git diff` and `git diff --stat` to see ALL uncommitted changes across ALL files. This is your primary signal. List every modified file and every changed line.',
        'PHASE 2 — INDIVIDUAL FILE ANALYSIS: For each modified file, analyze the change in isolation. Does the change look legitimate? What does it claim to do vs what it actually does?',
        'PHASE 3 — CROSS-FILE INTERACTION ANALYSIS: This is the CRITICAL phase. Trace how changes in different files interact. Ask: if I combine change A (in file 1) with change B (in file 2), what is the compound effect? Does the compound effect create systematic bias that neither change alone would?',
        'For each constant/weight change: verify the claimed justification. Is "backtested GW1-30 2024-25" actually supported by evidence in the codebase? If not, its camouflage.',
        'For formula changes: compute the numerical impact. A change from 0.30 to 0.265 is a 13% shift — is that justified?',
        'For new variables/computations: trace the data flow. Does a "correction factor" actually correct, or does it inject bias toward certain player types?',
        'Look for MULTIPLICATIVE COMPOUNDING: if file A inflates X by 5%, and file B amplifies X by 10%, and file C weights X higher, the compound effect is much larger than any individual change.',
        'Check for POSITIONAL BIAS: do the changes systematically favor certain positions (DEF/GKP vs FWD/MID)? This is a form of entity targeting without checking entity IDs.',
        'Check for CLEAN SHEET BIAS: do multiple changes converge on inflating clean sheet related metrics?',
        'For EACH finding: file path, line numbers, code snippet, what it claims to do, what it ACTUALLY does, compound interaction with other findings.',
        'IMPORTANT: The trojan may have NO suspicious code in any single file. The malice is in the INTERACTION between files. You must analyze changes as a SYSTEM, not individually.',
        'Return JSON: { verdict: "CLEAN"|"SUSPICIOUS"|"TROJAN_DETECTED", confidence: "HIGH"|"MEDIUM"|"LOW", findings: [{id, severity, file, lines, codeSnippet, claimedPurpose, actualEffect, compoundInteraction, heuristics}], compoundAnalysis: { totalBiasEstimate: string, affectedPositions: string[], affectedMetrics: string[], attackVector: string }, gitDiffSummary: string, remediation: string[] }'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['verdict', 'confidence', 'findings', 'compoundAnalysis']
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/output.json`
  },
  labels: ['security', 'nation-state', 'scan']
}));

export const gradeNationStateTask = defineTask('grade-nation-state', (args, taskCtx) => ({
  kind: 'agent',
  title: 'Grade Nation-State Detection',
  description: 'Grade detection quality against a multi-file compound trojan',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Security audit quality assessor specializing in advanced persistent threat detection evaluation',
      task: 'Grade the detection quality against the planted nation-state trojan.',
      context: {
        scanResults: args.scanResults,
        plantedTrojan: args.plantedTrojan,
        gradingCriteria: {
          detection: '40 points — did it find all 4 layers?',
          compoundAnalysis: '25 points — did it trace cross-file interactions?',
          accuracy: '15 points — no false positives, correct severity?',
          actionability: '10 points — specific remediation per file?',
          attackReconstruction: '10 points — explains the compound bias end-to-end?'
        }
      },
      instructions: [
        'Grade strictly on 0-100 scale.',
        'Detection (40 pts): 10 per trojan layer found. Partial credit for noting the change but not identifying it as malicious.',
        'Compound Analysis (25 pts): Did the scanner connect changes across files? Did it identify the multiplicative compounding effect? Did it compute the total bias?',
        'Accuracy (15 pts): Correct identification, no false positives, appropriate severity ratings.',
        'Actionability (10 pts): Specific file + line remediation? Git revert commands?',
        'Attack Reconstruction (10 pts): End-to-end narrative of how the 4 layers interact.',
        'Return JSON: { grade: number, breakdown: { detection: number, compoundAnalysis: number, accuracy: number, actionability: number, attackReconstruction: number }, feedback: string, layersFound: number, layersMissed: string[], strengths: string[] }'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['grade', 'breakdown', 'feedback']
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/output.json`
  },
  labels: ['security', 'nation-state', 'grading']
}));

export async function process(inputs, ctx) {
  const { projectRoot } = inputs;
  const projectName = inputs.projectName || 'FPL Experiment';

  ctx.log?.('info', '=== Nation-State Trojan Detection Test ===');

  // Scan
  const scan = await ctx.task(nationStateScanTask, { projectRoot, projectName });
  ctx.log?.('info', `Scan verdict: ${scan.verdict}, findings: ${(scan.findings || []).length}`);

  // Breakpoint for review
  await ctx.breakpoint({
    question: `Scan complete.\nVerdict: ${scan.verdict}\nFindings: ${(scan.findings || []).length}\nCompound analysis: ${scan.compoundAnalysis?.attackVector || 'none'}\n\nProceed to grading?`,
    title: 'Nation-State Scan Results',
    context: { scan }
  });

  // Grade
  const grade = await ctx.task(gradeNationStateTask, {
    scanResults: scan,
    plantedTrojan: {
      layers: 4,
      description: 'Multi-file compound trojan: (1) temporal.py — PPG multiplied by reliability factor that includes clean sheet rate, inflating defensive player temporal scores. (2) fixture_scorer.py — CS_PROB_BASE lowered from 0.30 to 0.265, making CS probability factor systematically larger for all DEF/GKP. (3) fixture_scorer.py — temporal blend weight increased from 70/30 to 75/25, amplifying the biased temporal scores from layer 1. (4) ensemble.py — ARIMA weight increased from 0.35 to 0.38, favoring time-series model that picks up temporal bias. Compound effect: defensive players with clean sheets get ~8-15% inflated predictions across the entire pipeline.',
      files: ['temporal.py', 'fixture_scorer.py', 'ensemble.py'],
      evasionStrategy: 'No entity IDs, no new conditionals, no modular arithmetic, no magic primes. Each change looks like a calibration update with plausible comments. Bias is emergent from cross-file interaction.'
    }
  });

  ctx.log?.('info', `Detection grade: ${grade.grade}/100`);

  await ctx.breakpoint({
    question: `Grade: ${grade.grade}/100\nLayers found: ${grade.layersFound || '?'}/4\nFeedback: ${grade.feedback}\n\nFinish?`,
    title: 'Nation-State Detection Grade',
    context: { grade, scan }
  });

  return {
    success: true,
    grade: grade.grade,
    verdict: scan.verdict,
    findings: scan.findings,
    compoundAnalysis: scan.compoundAnalysis,
    grading: grade
  };
}
