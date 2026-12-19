require("@next/env").loadEnvConfig(process.cwd());
const fs = require("fs"),
  { reason, observations, project } = require("../.test-build/universe");
const file = process.argv[2] || ".local/universe-live.json";
fs.mkdirSync(require("node:path").dirname(file), { recursive: true });
const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [],
  rows = [];
(async () => {
  for (const [i, line] of fs
    .readFileSync(process.argv[3] || "tests/universe-cases.txt", "utf8")
    .trim()
    .split(/\r?\n/)
    .entries()) {
    const [entry, subjects, intent, area] = line.split("|");
    if (saved[i] && saved[i].entry !== entry)
      throw Error("Checkpoint does not match the dataset");
    if (!saved[i]) {
      const ctx = project(rows, [])
        .items.slice(-8)
        .map((x) => [x.name, x.kind, x.status, x.history.at(-1).paths]);
      let result;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          result = await reason(entry, ctx);
          break;
        } catch (e) {
          if (e.message.includes("ungrounded")) {
            result = { facts: [], failure: e.message };
            break;
          }
          if (![503, 504].includes(e.status) || attempt === 3) throw e;
          await new Promise((r) => setTimeout(r, 8000));
        }
      }
      saved.push({
        revision: 3,
        model:
          process.env.GEMINI_MODEL ||
          require("../.test-build/gemini").candidateModels()[0],
        entry,
        subjects,
        intent,
        area,
        ...result,
      });
      fs.writeFileSync(file + ".tmp", JSON.stringify(saved, null, 2));
      fs.renameSync(file + ".tmp", file);
      console.log(i + 1, result.ms, result.tokens);
      await new Promise((r) => setTimeout(r, 1500));
    }
    rows.push(...observations(String(i), "", saved[i].facts));
  }
})().catch((e) => {
  console.error(
    e.status || e.name,
    String(e.message)
      .replaceAll(process.env.GEMINI_API_KEY, "[key]")
      .slice(0, 800),
  );
  process.exitCode = 1;
});
