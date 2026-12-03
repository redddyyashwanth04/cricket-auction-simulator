import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const sourcePath = process.argv[2];
const outputPath = process.argv[3];

if (!sourcePath || !outputPath) {
  throw new Error("Usage: node extract-live-seed.mjs <source.html> <output.json>");
}

const html = fs.readFileSync(sourcePath, "utf8");

function extractConst(name) {
  const start = html.indexOf(`const ${name}=`);
  if (start < 0) throw new Error(`Could not find ${name}`);

  const expressionStart = start + `const ${name}=`.length;
  let depth = 0;
  let quote = null;
  let escaped = false;

  for (let index = expressionStart; index < html.length; index += 1) {
    const char = html[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      continue;
    }
    if (char === "{" || char === "[" || char === "(") depth += 1;
    if (char === "}" || char === "]" || char === ")") depth -= 1;
    if (depth === 0 && char === ";") {
      return html.slice(expressionStart, index);
    }
  }
  throw new Error(`Could not finish parsing ${name}`);
}

function evaluate(name) {
  const expression = extractConst(name);
  return vm.runInNewContext(`(${expression})`, Object.create(null), {
    timeout: 2000,
  });
}

const leagues = evaluate("LEAGUES");
const franchises = evaluate("FR");
const players = evaluate("PL");
const homeFlags = evaluate("HOME_FLAGS");
const leagueRules = evaluate("LEAGUE_RULES");

const output = {
  generatedAt: new Date().toISOString(),
  source: "https://cricketauctionlive.vercel.app/",
  leagues: leagues.map((league) => ({
    ...league,
    franchises: franchises[league.id] ?? [],
    homeFlags: homeFlags[league.id] ?? [],
    rules: leagueRules[league.id],
    players: (players[league.id] ?? []).map((player) => ({
      ...player,
      statsList: String(player.stats ?? "")
        .split("|")
        .map((stat) => stat.trim())
        .filter(Boolean),
      photo: null,
    })),
  })),
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));

console.log(
  JSON.stringify(
    {
      outputPath,
      leagues: output.leagues.length,
      players: output.leagues.reduce(
        (total, league) => total + league.players.length,
        0,
      ),
    },
    null,
    2,
  ),
);
