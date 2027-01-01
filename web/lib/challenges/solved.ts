/** Solving a challenge is recorded like any other step, so it keeps the streak. */
export const challengeStepId = (slug: string) => `challenge-${slug}`;
/** Where the learner's own code for a "fix" challenge is kept. */
export const challengeCodeKey = (slug: string) => `challenge:${slug}`;
