/** Is a challenge ready to share? It must be complete, and its own solution must work. */
import { problemWith } from "@/lib/projects/bench";
import type { CheckResult } from "@/lib/projects/types";
import { beats, isExpectation, parseScript, play, runTests, ScriptError } from "./script";
import type { BreakChallenge, Challenge, FixChallenge } from "./types";

const check = (label: string, problem: string | null): CheckResult => ({ label, passed: problem === null, detail: problem ?? "" });

const startProblem = (source: string) => {
  const problem = source.trim() ? problemWith(source) : { message: "It is empty.", line: 1 };
  return problem && `Line ${problem.line}. ${problem.message}`;
};

function vetBreak({ code, win, solution }: BreakChallenge): CheckResult[] {
  const broken = startProblem(code);
  if (broken) return [check("The sketch runs", broken)];
  const goal = "on" in win ? `pin ${win.on} goes on` : `it prints “${win.says}”`;
  if ("says" in win && !win.says.trim()) return [check("There is a goal", "Write the text the board must print.")];

  const idle = play(code, [{ do: "wait", value: 5000 }]);
  const results = [
    check("The sketch runs", idle.failure),
    check("It does not solve itself", beats(win, idle.rose, idle.text) ? `Left alone, ${goal}. The goal has to take some work.` : null),
  ];
  if (!solution.trim()) return [...results, check("Your solution wins", "Write the steps that solve it.")];
  const steps = parseScript(solution).flatMap((test) => test.steps);
  if (steps.some(isExpectation)) results.push(check("Your solution wins", "Use only send, hold, set, wait and power here."));
  else {
    const run = play(code, steps);
    results.push(check("Your solution wins", run.failure ?? (beats(win, run.rose, run.text) ? null : `After these steps the goal is not met: ${goal}.`)));
  }
  return results;
}

function vetFix({ code, solution, tests }: FixChallenge): CheckResult[] {
  const results = [check("The faulty sketch runs", startProblem(code)), check("Your fixed sketch runs", startProblem(solution))];
  if (results.some(({ passed }) => !passed)) return results;
  const parsed = parseScript(tests);
  const pointless = parsed.find(({ steps }) => !steps.some(isExpectation));
  if (parsed.length === 0 || pointless) {
    return [...results, check("The tests check something", pointless ? `“${pointless.label}” needs an on, off, says or never line.` : "Write at least one test.")];
  }
  const failed = runTests(solution, tests).find(({ passed }) => !passed);
  const catches = runTests(code, tests).some(({ passed }) => !passed);
  return [
    ...results,
    check("Your fixed sketch passes every test", failed ? `${failed.label}: ${failed.detail}` : null),
    check("The faulty sketch fails a test", catches ? null : "It passes them all, so there is nothing to fix. Add a test that catches the fault."),
  ];
}

export function vet(challenge: Challenge): CheckResult[] {
  const missing: string[] = [];
  if (challenge.title.trim().length < 3) missing.push("a title");
  if (challenge.about.trim().length < 30) missing.push("a story of a sentence or two");
  if (challenge.explanation.trim().length < 30) missing.push("an explanation of why it works");
  if (challenge.kind === "hardware") {
    if (!challenge.needs.some((item) => item.trim())) missing.push("a list of parts");
    if (!challenge.steps.some((item) => item.trim())) missing.push("the steps");
    if (!challenge.question.trim() || !challenge.answer.trim()) missing.push("a question and its answer");
  }
  const words = check("The writing is complete", missing.length ? `Still needs ${missing.join(", ")}.` : null);
  if (challenge.kind === "hardware") return [words];
  try {
    return [words, ...(challenge.kind === "break" ? vetBreak(challenge) : vetFix(challenge))];
  } catch (error) {
    if (!(error instanceof ScriptError)) throw error;
    return [words, check(challenge.kind === "break" ? "Your solution wins" : "The tests can be read", error.message)];
  }
}
