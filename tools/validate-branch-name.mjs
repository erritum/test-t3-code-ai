// Read from the environment, not shell interpolation: branch names are untrusted input.
const branchName = process.env.BRANCH_NAME ?? '';
// Hyphens separate repetitions and cannot occur in the alphanumeric groups.
// eslint-disable-next-line security/detect-unsafe-regex
const match = /^(feat|chore|bug)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.exec(branchName);
// JavaScript's $ can match before a trailing newline; require the whole input.
const valid = match !== null && match[0] === branchName;

if (!valid) {
  console.error(
    'Invalid branch name. Use feat/, chore/ or bug/ followed by lowercase words or numbers separated by single hyphens. Example: bug/fix-year-selection',
  );
  process.exitCode = 1;
} else {
  console.log('Branch name follows the convention.');
}
