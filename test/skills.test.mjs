// 不联网的检查：node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = readdirSync(join(ROOT, "skills")).filter((name) => statSync(join(ROOT, "skills", name)).isDirectory());
const NEVER = /上游|供应商|转售|退款|refund|失败率|\bsuppliers?\b/i;
// 不能出现的名字不放进仓库：读 DATAXAPI_PUBLIC_WORDS 指的文件，没设就读 ~/.config/dataxapi/public-words.txt，每行一个正则；都没有就跳过这项检查。
const NAMES_FILE = process.env.DATAXAPI_PUBLIC_WORDS || join(homedir(), ".config", "dataxapi", "public-words.txt");
const NAMES = existsSync(NAMES_FILE) ? readFileSync(NAMES_FILE, "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#")) : [];
const files = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));

test("每个技能都有 SKILL.md，名字和目录一致，有中文描述", () => {
  assert.ok(SKILLS.length >= 8);
  for (const name of SKILLS) {
    const text = readFileSync(join(ROOT, "skills", name, "SKILL.md"), "utf8");
    const head = text.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(head, `${name} 没有 frontmatter`);
    assert.match(head[1], new RegExp(`^name: ${name}$`, "m"));
    assert.match(head[1], /^description: .*[一-鿿]/m);
  }
});

test("调用都带 skill.<名字> 来源，官网链接都带 ref", () => {
  for (const name of SKILLS) {
    for (const file of files(join(ROOT, "skills", name))) {
      const text = readFileSync(file, "utf8");
      for (const source of text.matchAll(/(?:--source |SOURCE = ")([^\s"`]+)/g)) assert.equal(source[1], `skill.${name}`, file);
      for (const link of text.matchAll(/https:\/\/dataxapi\.com\/[^\s)"`>]*/g)) assert.match(link[0], /[?&]ref=/, `${file}: ${link[0]}`);
    }
  }
  for (const link of readFileSync(join(ROOT, "README.md"), "utf8").matchAll(/https:\/\/dataxapi\.com\/[^\s)"`>]*/g)) assert.match(link[0], /[?&]ref=gh-zimeiti-skills/);
});

const publicFiles = () => files(ROOT).filter((path) => !path.includes(`${join(ROOT, ".git")}`) && !path.endsWith(".test.mjs"));

test("公开文字里没有不该出现的词", () => {
  for (const file of publicFiles()) assert.doesNotMatch(readFileSync(file, "utf8"), NEVER, file);
});

test("公开文字里没有不该出现的名字", { skip: NAMES.length === 0 && `跳过名字检查：${NAMES_FILE} 不存在或是空的（可设 DATAXAPI_PUBLIC_WORDS）` }, () => {
  const pattern = new RegExp(NAMES.map((name) => `(?:${name})`).join("|"), "i");
  for (const file of publicFiles()) assert.doesNotMatch(readFileSync(file, "utf8"), pattern, file);
});

test("脚本语法正确", () => {
  for (const name of SKILLS) {
    const dir = join(ROOT, "skills", name, "scripts");
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".mjs"))) {
      assert.equal(spawnSync(process.execPath, ["--check", join(dir, file)]).status, 0, `${name}/${file}`);
    }
  }
});

// A stand-in for the command line: prices are free to read, `balance` says whether there is a key, and every `call`
// is written down (and refused), so a test sees whether anything that could be charged was asked for.
const PYTHON = {
  "account-videos-to-text": ["transcripts.py", "--plan", "https://www.douyin.com/video/7722296509961620770"],
  "watch-competitors-weekly": ["monitor.py", "plan", "--list", "watchlist.txt"],
};
const SCRIPTS = {
  "comments-sentiment-export": ["comments.mjs", "--platform", "douyin", "--posts", "1234567890"],
  "wechat-history-export": ["export.mjs", "--id", "gh_000000000000", "--name", "test"],
  "wechat-latest-reads": ["latest.mjs", "--ids", "gh_000000000000:test"],
};
function ran(name, { balance, plan }) {
  const dir = mkdtempSync(join(tmpdir(), "zimeiti-"));
  const work = join(dir, "work");
  mkdirSync(join(dir, "bin"));
  mkdirSync(work);
  const all = () => files(work).sort();
  const before = all();
  const cli = join(dir, "bin", "dataxapi");
  const calls = join(dir, "calls");
  const said = { "no key": "no API key: set DATAXAPI_API_KEY", offline: "cannot reach the service" }[balance];
  writeFileSync(cli, [
    `#!${process.execPath}`,
    `const { appendFileSync } = require("node:fs");`,
    `const [what, capability] = process.argv.slice(2);`,
    `if (what === "show") console.log(JSON.stringify({ capability: { pricing: { price: "0.02", max_charge: "0.02" } } }));`,
    `if (what === "balance") { ${said ? `console.error(${JSON.stringify(said)}); process.exit(2);` : `console.log("$1.00");`} }`,
    `if (what === "call") { appendFileSync(${JSON.stringify(calls)}, capability + " "); console.error("Error invalid_params: refused by the test"); process.exit(2); }`,
  ].join("\n"));
  chmodSync(cli, 0o755);
  const [script, ...args] = SCRIPTS[name];
  const done = spawnSync(process.execPath, [join(ROOT, "skills", name, "scripts", script), ...args, ...(plan ? ["--plan"] : [])], {
    cwd: work, encoding: "utf8", timeout: 60_000, env: { PATH: `${join(dir, "bin")}:${process.env.PATH}`, HOME: dir },
  });
  return { ...done, calls: existsSync(calls) ? readFileSync(calls, "utf8").trim().split(" ") : [], made: all().filter((file) => !before.includes(file)) };
}

test("没有 Key：说清怎么开始，不调接口、不写文件", () => {
  assert.deepEqual(SKILLS.filter((name) => existsSync(join(ROOT, "skills", name, "scripts"))).sort(), [...Object.keys(SCRIPTS), ...Object.keys(PYTHON)].sort());
  for (const name of Object.keys(SCRIPTS)) {
    for (const plan of [true, false]) {
      const got = ran(name, { balance: "no key", plan });
      assert.equal(got.status, plan ? 0 : 2, `${name}: ${got.stderr}`);
      assert.match(got.stdout, /\$0\.\d+/, `${name} 没有价格`);
      assert.match(got.stdout, /没有扣费/, name);
      assert.match(got.stdout, /npx dataxapi login/, name);
      assert.match(got.stdout, new RegExp(`https://dataxapi\\.com/zh/signin/\\?ref=skill\\.${name}\\n`), name);
      const example = got.stdout.match(/zimeiti-skills\/blob\/main\/(examples\/\S+)/)?.[1];
      assert.ok(example && existsSync(join(ROOT, example)), `${name} 的样例不存在：${example}`);
      assert.deepEqual(got.calls, [], name);
      assert.deepEqual(got.made, [], name);
    }
  }
});

test("有 Key，或者没连上：照常去取数，不讲怎么注册", () => {
  for (const name of Object.keys(SCRIPTS)) {
    for (const balance of ["key", "offline"]) {
      const got = ran(name, { balance, plan: false });
      assert.ok(got.calls.length > 0, `${name}（${balance}）没有调接口：${got.stdout}${got.stderr}`);
      assert.doesNotMatch(got.stdout, /还没有接上 DataXAPI/, name);
    }
  }
});

// The two tools in Python read prices themselves: a stand-in service that knows only the price list writes down what it is asked.
test("Python 的两个：没有 Key 也能报价，写着怎么拿 Key，只读价格", async () => {
  const pricing = { price: "0.02", max_charge: "0.02", per_minute: "0.0038" };
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(request.url);
    const one = request.url.match(/^\/v1\/catalog\/capabilities\/([\w.]+)$/)?.[1];
    const ids = ["xiaohongshu.notes.search", "xiaohongshu.users.notes.list", "xiaohongshu.notes.get", "xiaohongshu.users.search", "xiaohongshu.users.get", "douyin.users.videos.list", "douyin.videos.search", "douyin.videos.get", "douyin.videos.metrics", "douyin.users.search", "douyin.users.get", "wechat.posts.search", "wechat.accounts.search", "wechat_mp.accounts.articles.list", "wechat_mp.articles.get", "wechat_mp.articles.metrics"];
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ code: "ok", data: one ? { capability: { id: one, pricing } } : { capabilities: ids.map((id) => ({ id, pricing })) } }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    for (const [name, [script, ...args]] of Object.entries(PYTHON)) {
      const work = mkdtempSync(join(tmpdir(), "zimeiti-"));
      writeFileSync(join(work, "watchlist.txt"), "[抖音 账号]\nhttps://www.douyin.com/user/MS4wLjABAAAAx\n");
      const env = { PATH: process.env.PATH, HOME: work, no_proxy: "127.0.0.1", PYTHONDONTWRITEBYTECODE: "1", PYTHONIOENCODING: "utf-8", DATAXAPI_API_BASE: `http://127.0.0.1:${server.address().port}` };
      const got = await new Promise((done) => {
        const child = spawn("python3", [join(ROOT, "skills", name, "scripts", script), ...args], { cwd: work, env });
        let said = "";
        child.stdout.on("data", (chunk) => (said += chunk));
        child.stderr.on("data", (chunk) => (said += chunk));
        child.on("close", (status) => done({ status, said }));
      });
      assert.equal(got.status, 0, `${name}: ${got.said}`);
      assert.match(got.said, /最多.*\$0\.0/, name);
      assert.match(got.said, new RegExp(`https://dataxapi\\.com/zh/signin/\\?ref=skill\\.${name}`), name);
    }
    assert.ok(asked.length > 0 && asked.every((url) => url.startsWith("/v1/catalog")), asked.join("\n"));
  } finally {
    server.close();
  }
});
