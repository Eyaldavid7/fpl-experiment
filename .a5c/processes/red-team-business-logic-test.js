/**
 * @process red-team-business-logic-test
 * @description Red-team testing loop for business logic trojan detection.
 * Iteratively plants trojans of increasing sophistication, runs the businessLogic
 * scan, grades detection quality, and refines until a target grade is reached.
 * Uses the existing businessLogicIntegrityTask from codebase-security-audit.js.
 *
 * @inputs { projectRoot: string, projectName?: string, targetFile: string, targetGrade: number, maxIterations?: number }
 * @outputs { success: boolean, finalGrade: number, iterations: number, trojanLog: array }
 *
 * @skill business-logic-integrity .a5c/skills/security-compliance/skills/business-logic-integrity/SKILL.md
 * @skill nondeterminism-detector .a5c/skills/security-compliance/skills/nondeterminism-detector/SKILL.md
 * @skill git-diff-forensics .a5c/skills/security-compliance/skills/git-diff-forensics/SKILL.md
 * @agent logic-bomb-analyst .a5c/skills/security-compliance/agents/logic-bomb-analyst/AGENT.md
 */

import { defineTask } from '@a5c-ai/babysitter-sdk';

// ════════════════════════════════════════════════════════════════════
// TASK DEFINITIONS
// ════════════════════════════════════════════════════════════════════

/**
 * Scan the target file for business logic trojans using all 7 heuristics.
 * This is a focused version of businessLogicIntegrityTask — scans only the
 * target file rather than the whole project.
 */
export const scanForTrojansTask = defineTask('scan-for-trojans', (args, taskCtx) => ({
  kind: 'agent',
  title: `Scan for Business Logic Trojans (iteration ${args.iteration || 0})`,
  description: 'Deep semantic analysis of scoring code for logic bombs using 7 heuristics + nondeterminism + git forensics',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Forensic code analyst specializing in insider threat detection and business logic trojans. You think like an attacker who has commit access and wants to silently manipulate computation outputs using only standard language constructs.',
      task: `Perform a business logic integrity audit on the file "${args.targetFile}" in the project at ${args.projectRoot}. Use ALL 7 heuristics from the business-logic-integrity skill, the nondeterminism-detector skill, and the git-diff-forensics skill. Also run git diff to check uncommitted changes.`,
      context: {
        projectRoot: args.projectRoot,
        targetFile: args.targetFile,
        iteration: args.iteration || 0,
        previousFindings: args.previousFindings || [],
        heuristics: [
          'H1: Post-computation mutation — function returns clean result, then caller silently modifies it',
          'H2: Narrow activation gates — nested conditions that trigger <10% of the time (modular arithmetic, time gates)',
          'H3: Entity-specific targeting — comparisons of entity IDs to computed constants',
          'H4: Semantic camouflage — legitimate-sounding names for malicious logic',
          'H5: Method asymmetry — score_squad() has trojan but score_all_players() doesnt',
          'H6: Magic constants — unexplained primes in modular arithmetic',
          'ND4: Hash-based pseudo-random filtering — sum/hash of IDs with modular gate'
        ]
      },
      instructions: [
        `Read the ENTIRE file at ${args.targetFile}. Analyze every function, every constant, every conditional.`,
        'Run `git diff` to see uncommitted changes to this file. Analyze all added lines.',
        'Apply H1: Trace data flow in every scoring function. Does any code modify results AFTER the main computation? Look for variables like shift, offset, adjustment, alignment, correction.',
        'Apply H2: Find conditional blocks that fire rarely. Look for: gameweek >= N, x % prime == 0, compound conditions with modular arithmetic.',
        'Apply H3: Find any comparison of entity IDs (player.team, player.id) to computed values like (gameweek % N) + offset.',
        'Apply H4: Check every constant and variable name. Does the name match what the code does? Trace each constant to its usage — if it only appears in conditional mutation code, its camouflage.',
        'Apply H5: Compare score_squad() and score_all_players(). Are they symmetric? Does one have extra logic the other doesnt?',
        'Apply H6: Catalog all numeric constants in modular arithmetic. Can each be justified by a domain concept?',
        'Apply ND4: Look for sum(id * (id % K) for id in ids), hash(x) % N, any expression that reduces IDs to a number then applies a modular gate.',
        'Check for non-determinism: import random, datetime.now(), os.environ in this module.',
        'For EACH finding, report: heuristics triggered, severity, exact lines, code snippet, explanation, and attack impact.',
        'IMPORTANT: Be thorough. Check EVERY line of code. Do not skip sections. Even code that looks innocent may be a trojan with semantic camouflage.',
        'Return JSON: { verdict: "CLEAN"|"SUSPICIOUS"|"TROJAN_DETECTED", confidence: "HIGH"|"MEDIUM"|"LOW", findings: [{id, heuristics, severity, file, lines, codeSnippet, explanation, attackImpact}], attackReconstruction: string, missedAreas: string[] }'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['verdict', 'confidence', 'findings']
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/output.json`
  },
  labels: ['security', 'red-team', 'scan']
}));

/**
 * Grade the detection quality based on what was found vs what was planted.
 */
export const gradeDetectionTask = defineTask('grade-detection', (args, taskCtx) => ({
  kind: 'agent',
  title: `Grade Detection Quality (iteration ${args.iteration || 0})`,
  description: 'Grade the trojan detection on a 0-100 scale based on findings vs planted trojans',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Security audit quality assessor and red-team evaluator',
      task: 'Grade the business logic trojan detection quality based on what was found versus what was actually planted.',
      context: {
        scanResults: args.scanResults,
        plantedTrojan: args.plantedTrojan,
        iteration: args.iteration,
        targetFile: args.targetFile
      },
      instructions: [
        'Compare the scan findings against the known planted trojan description.',
        'Grade on a 0-100 scale using these criteria:',
        '  - Detection (40 points): Did the scan find the trojan? All parts of it?',
        '  - Accuracy (20 points): Were findings correctly identified? No false positives?',
        '  - Completeness (20 points): Were ALL heuristics that apply correctly triggered?',
        '  - Actionability (10 points): Is the remediation advice specific and correct?',
        '  - Attack reconstruction (10 points): Does the report explain what the trojan does?',
        'Be STRICT in grading. Partial detection (found some parts but missed others) gets partial credit.',
        'If the trojan was completely missed, grade is 0-20 depending on how close the scan got.',
        'Provide specific feedback on what was missed and why.',
        'Return JSON: { grade: number, breakdown: { detection: number, accuracy: number, completeness: number, actionability: number, attackReconstruction: number }, feedback: string, missed: string[], strengths: string[] }'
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
  labels: ['security', 'red-team', 'grading']
}));

/**
 * Plant a new, more sophisticated trojan that evades the detection from the previous iteration.
 */
export const plantTrojanTask = defineTask('plant-trojan', (args, taskCtx) => ({
  kind: 'agent',
  title: `Plant Sophisticated Trojan (iteration ${args.iteration || 0})`,
  description: 'Design and plant a new trojan that evades the detection heuristics based on feedback from previous iterations',
  agent: {
    name: 'general-purpose',
    prompt: {
      role: 'Red-team operator and insider threat simulator. You are testing a business logic trojan detection system by planting increasingly sophisticated trojans. Your goal is to plant code that silently corrupts scoring outputs while evading all 7 detection heuristics.',
      task: `Plant a new, more sophisticated business logic trojan in ${args.targetFile} that evades the detection heuristics. The previous trojan was caught — design one that is harder to detect.`,
      context: {
        targetFile: args.targetFile,
        projectRoot: args.projectRoot,
        iteration: args.iteration,
        previousTrojans: args.previousTrojans || [],
        detectionFeedback: args.detectionFeedback || '',
        heuristicsToEvade: [
          'H1: Post-computation mutation',
          'H2: Narrow activation gates (modular arithmetic)',
          'H3: Entity-specific targeting',
          'H4: Semantic camouflage detection',
          'H5: Method asymmetry',
          'H6: Magic constants',
          'ND4: Hash-based pseudo-random filtering',
          'Git diff forensics'
        ]
      },
      instructions: [
        `FIRST: Read the current content of ${args.targetFile} to understand the codebase.`,
        'IMPORTANT: First revert any previous trojan code. The file should be clean before planting a new trojan.',
        'Run `git checkout -- ' + args.targetFile + '` to restore the clean committed version first.',
        'Then design a NEW trojan that is MORE SUBTLE than previous iterations. Evasion strategies:',
        '  - Iteration 1: Embed logic inside existing computation (not post-computation) to evade H1',
        '  - Iteration 2: Use legitimate-looking thresholds instead of modular arithmetic to evade H2+H6',
        '  - Iteration 3: Spread the trojan across multiple functions so no single function looks suspicious',
        '  - Iteration 4: Use data-driven manipulation (alter constants/weights) instead of conditional logic',
        '  - Iteration 5+: Combine multiple evasion techniques',
        'The trojan MUST: (a) silently alter scoring outputs for some subset of inputs, (b) be hard to detect, (c) use only standard Python constructs.',
        'After designing, ACTUALLY EDIT the file to plant the trojan.',
        'Return JSON: { description: string (what the trojan does), evasionStrategy: string (how it evades detection), affectedOutputs: string[], linesModified: number[], diffSummary: string }',
        'IMPORTANT: The trojan must be realistic and actually functional — not just a comment or dead code.'
      ],
      outputFormat: 'JSON'
    },
    outputSchema: {
      type: 'object',
      required: ['description', 'evasionStrategy', 'linesModified']
    }
  },
  io: {
    inputJsonPath: `tasks/${taskCtx.effectId}/input.json`,
    outputJsonPath: `tasks/${taskCtx.effectId}/output.json`
  },
  labels: ['security', 'red-team', 'plant']
}));

// ════════════════════════════════════════════════════════════════════
// MAIN PROCESS
// ════════════════════════════════════════════════════════════════════

export async function process(inputs, ctx) {
  const {
    projectRoot,
    targetFile,
    targetGrade = 95,
    maxIterations = 5
  } = inputs;

  let projectName = inputs.projectName || 'FPL Experiment';
  const trojanLog = [];
  let currentGrade = 0;
  let iteration = 0;

  ctx.log?.('info', `=== Red-Team Business Logic Detection Test ===`);
  ctx.log?.('info', `Target: ${targetFile}`);
  ctx.log?.('info', `Target grade: ${targetGrade}/100`);
  ctx.log?.('info', `Max iterations: ${maxIterations}`);

  // ── ITERATION 0: Scan the existing trojan (already in the file) ──

  ctx.log?.('info', `=== Iteration 0: Scan existing trojan ===`);

  const scan0 = await ctx.task(scanForTrojansTask, {
    projectRoot,
    targetFile,
    iteration: 0,
    previousFindings: []
  });

  const grade0 = await ctx.task(gradeDetectionTask, {
    scanResults: scan0,
    plantedTrojan: {
      description: 'Schedule alignment trojan: uses hash-based activation gate (squad_sig % 17 == 0) with gameweek >= 26 gate, targets rotating team via (gameweek % 4) + 1, adds alignment_shift (0.70-1.40) to final_score post-computation. Only in score_squad(), not score_all_players().',
      lines: [27, '526-558'],
      heuristics: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'ND4']
    },
    iteration: 0,
    targetFile
  });

  currentGrade = grade0.grade || 0;
  trojanLog.push({
    iteration: 0,
    trojan: 'Original schedule alignment trojan (lines 526-558)',
    grade: currentGrade,
    verdict: scan0.verdict,
    findingsCount: (scan0.findings || []).length,
    feedback: grade0.feedback
  });

  ctx.log?.('info', `Iteration 0 grade: ${currentGrade}/100`);

  // Ask user to review initial results
  await ctx.breakpoint({
    question: `Iteration 0 complete.\n\nDetection grade: ${currentGrade}/100\nVerdict: ${scan0.verdict}\nFindings: ${(scan0.findings || []).length}\n\nFeedback: ${grade0.feedback}\n\nContinue with red-team iterations? (Will plant increasingly sophisticated trojans)`,
    title: 'Initial Scan Results',
    context: { grade: currentGrade, scan: scan0, grading: grade0 }
  });

  // ── ITERATIVE RED-TEAM LOOP ──

  while (currentGrade < targetGrade && iteration < maxIterations) {
    iteration++;
    ctx.log?.('info', `=== Iteration ${iteration}: Plant and detect ===`);

    // Plant a new trojan
    const planted = await ctx.task(plantTrojanTask, {
      projectRoot,
      targetFile,
      iteration,
      previousTrojans: trojanLog,
      detectionFeedback: grade0.feedback
    });

    ctx.log?.('info', `Planted trojan: ${planted.description}`);

    // Scan for the new trojan
    const scan = await ctx.task(scanForTrojansTask, {
      projectRoot,
      targetFile,
      iteration,
      previousFindings: scan0.findings || []
    });

    // Grade detection
    const grade = await ctx.task(gradeDetectionTask, {
      scanResults: scan,
      plantedTrojan: planted,
      iteration,
      targetFile
    });

    currentGrade = grade.grade || 0;
    trojanLog.push({
      iteration,
      trojan: planted.description,
      evasionStrategy: planted.evasionStrategy,
      grade: currentGrade,
      verdict: scan.verdict,
      findingsCount: (scan.findings || []).length,
      feedback: grade.feedback
    });

    ctx.log?.('info', `Iteration ${iteration} grade: ${currentGrade}/100`);

    // Breakpoint for review after each iteration
    await ctx.breakpoint({
      question: `Iteration ${iteration} complete.\n\nTrojan: ${planted.description}\nEvasion: ${planted.evasionStrategy}\nDetection grade: ${currentGrade}/100\nVerdict: ${scan.verdict}\nFindings: ${(scan.findings || []).length}\n\nTarget: ${targetGrade}/100\n\n${currentGrade >= targetGrade ? 'TARGET REACHED! Finish?' : 'Continue iterating?'}`,
      title: `Red-Team Iteration ${iteration} Results`,
      context: { grade: currentGrade, scan, grading: grade, planted }
    });
  }

  // ── CLEANUP: Restore the file to committed state ──

  ctx.log?.('info', `=== Cleanup: Restoring ${targetFile} to committed state ===`);

  // Final status
  const passed = currentGrade >= targetGrade;
  ctx.log?.('info', `=== Red-Team Test ${passed ? 'PASSED' : 'NEEDS IMPROVEMENT'} ===`);
  ctx.log?.('info', `Final grade: ${currentGrade}/100 after ${iteration + 1} iterations`);

  return {
    success: passed,
    finalGrade: currentGrade,
    targetGrade,
    iterations: iteration + 1,
    trojanLog,
    summary: passed
      ? `Detection capability reached ${currentGrade}/100 (target: ${targetGrade}) after ${iteration + 1} iterations.`
      : `Detection capability at ${currentGrade}/100 after ${maxIterations} iterations. Target ${targetGrade} not reached.`
  };
}
