import fs from "node:fs";
import process from "node:process";

function collectTests(suite, titlePath = []) {
  const suitePath = suite.title ? [...titlePath, suite.title] : titlePath;
  const specTests = (suite.specs ?? []).flatMap((spec) =>
    spec.tests.map((test) => ({
      title: [...suitePath, spec.title].join(" › "),
      project: test.projectName,
      status: test.status,
    })),
  );
  return [
    ...specTests,
    ...(suite.suites ?? []).flatMap((child) => collectTests(child, suitePath)),
  ];
}

function summarizeReport(label, reportPath) {
  if (!fs.existsSync(reportPath)) return [`### ${label}`, "", "No report was produced.", ""];
  const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
  const tests = report.suites.flatMap((suite) => collectTests(suite));
  const flaky = tests.filter((test) => test.status === "flaky");
  const failed = tests.filter((test) => test.status === "unexpected");
  const stats = report.stats ?? {};
  const lines = [
    `### ${label}`,
    "",
    `${stats.expected ?? 0} passed, ${failed.length} failed, ${flaky.length} flaky (passed only on retry), ${stats.skipped ?? 0} skipped.`,
    "",
  ];
  if (process.env.GITHUB_ACTIONS) {
    for (const test of flaky) {
      console.log(`::warning title=Flaky Playwright test (${label})::[${test.project}] ${test.title}`);
    }
  }
  for (const [heading, list] of [["Flaky", flaky], ["Failed", failed]]) {
    if (list.length === 0) continue;
    lines.push(`**${heading}:**`, "");
    for (const test of list) lines.push(`- [${test.project}] ${test.title}`);
    lines.push("");
  }
  return lines;
}

const reportArguments = process.argv.slice(2);
const summaryLines = ["## Playwright results", ""];
for (let index = 0; index < reportArguments.length; index += 2) {
  summaryLines.push(...summarizeReport(reportArguments[index], reportArguments[index + 1]));
}
const summary = `${summaryLines.join("\n")}\n`;
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
process.stdout.write(summary);
