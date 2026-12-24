// 不联网的检查：node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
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
      const text = readFileSync(file, "utf8").replaceAll("{T('zh/', '')}", "zh/");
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

// A stand-in for the service on this computer: the price list is free, everything else is written down and answered from `answers`.
const PRICING = { price: "0.02", max_charge: "0.02", per_minute: "0.0038" };
const PRICED = ["tiktok.users.videos.list", "tiktok.users.get", "tiktok.videos.get", "tiktok.videos.search", "xiaohongshu.notes.search", "xiaohongshu.users.notes.list", "xiaohongshu.notes.get", "xiaohongshu.users.search", "xiaohongshu.users.get", "douyin.users.videos.list", "douyin.videos.search", "douyin.videos.get", "douyin.videos.metrics", "douyin.users.search", "douyin.users.get", "wechat.posts.search", "wechat.accounts.search", "wechat_mp.accounts.articles.list", "wechat_mp.articles.get", "wechat_mp.articles.metrics"];
async function service(t, answer = () => ({ code: "ok", data: { items: [] }, meta: { billing: { amount: "0.02" } } })) {
  const asked = [];
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://x");
    const one = { path: url.pathname, params: Object.fromEntries(url.searchParams), key: request.headers.authorization, token: request.headers["idempotency-key"], source: request.headers["x-source"] };
    asked.push(one);
    const got = url.pathname.startsWith("/v1/catalog")
      ? { code: "ok", data: url.pathname.endsWith("/capabilities") ? { capabilities: PRICED.map((id) => ({ id, pricing: PRICING })) } : { capability: { id: url.pathname.split("/").at(-1), pricing: PRICING } } }
      : answer(one, asked);
    if (got === null) return request.socket.destroy();
    if (got.location) return response.writeHead(302, { Location: got.location + request.url }).end();
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(got));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { asked, port: server.address().port, paid: () => asked.filter((one) => !/^\/v1\/(catalog|balance|account)/.test(one.path)) };
}

const LONG = "https://mp.weixin.qq.com/s?__biz=MjM5MjAxNDM4MA==&mid=2667038683&idx=1&sn=0422127e651acd7f6cf6ef7e1cff04bc";
const SCRIPTS = {
  "comments-sentiment-export": ["comments.mjs", "--platform", "douyin", "--posts", "1234567890"],
  "wechat-history-export": ["export.mjs", "--id", "gh_000000000000", "--name", "test"],
  "wechat-latest-reads": ["latest.mjs", "--ids", "gh_000000000000:test"],
};
const PYTHON = {
  "account-videos-to-text": ["transcripts.py", "https://www.douyin.com/video/7722296509961620770", "https://www.youtube.com/@NASA"],
  "watch-competitors-weekly": ["monitor.py", "run", "--list", "watchlist.txt"],
};
const EVERY = Object.entries({ ...SCRIPTS, ...PYTHON });
const folder = () => {
  const work = mkdtempSync(join(tmpdir(), "zimeiti-"));
  writeFileSync(join(work, "watchlist.txt"), "[抖音 账号]\nhttps://www.douyin.com/user/MS4wLjABAAAAx\n[TikTok 账号]\n@starbucks\n");
  return work;
};
// The scripts have no switch for tests: their requests to api.dataxapi.com are turned to `base` in the process, before the script starts.
// A request to anywhere else fails the run.
const SWAP_NODE = `data:text/javascript,${encodeURIComponent(`const real = fetch; globalThis.fetch = (url, more) => {
  if (!String(url).startsWith("https://api.dataxapi.com/v1/")) { console.error("asked " + url); process.exit(99); }
  return real(String(url).replace("https://api.dataxapi.com", process.env.TEST_SERVICE), more);
};`)}`;
const SWAP_PYTHON = `import os, runpy, sys, urllib.request as u
real = u.Request
def swapped(url, *rest, **more):
    if not url.startswith("https://api.dataxapi.com/v1/"):
        print("asked", url, flush=True); os._exit(99)
    return real(url.replace("https://api.dataxapi.com", os.environ["TEST_SERVICE"]), *rest, **more)
u.Request = swapped
sys.argv = sys.argv[1:]
runpy.run_path(sys.argv[0], run_name="__main__")`;
function run(name, args, { base, key, work = folder(), env: extra = {} }) {
  const env = { PATH: process.env.PATH, HOME: work, no_proxy: "*", PYTHONDONTWRITEBYTECODE: "1", PYTHONIOENCODING: "utf-8", TEST_SERVICE: base, ...extra, ...(key ? { DATAXAPI_API_KEY: key } : {}) };
  return new Promise((done, fail) => {
    const [program, ...swap] = args[0].endsWith(".py") ? ["python3", "-c", SWAP_PYTHON] : [process.execPath, "--import", SWAP_NODE];
    const child = spawn(program, [...swap, join(ROOT, "skills", name, "scripts", args[0]), ...args.slice(1)], { cwd: work, env });
    let said = "";
    child.stdout.on("data", (chunk) => (said += chunk));
    child.stderr.on("data", (chunk) => (said += chunk));
    child.on("close", (status) => (status === 99 ? fail(new Error(said)) : done({ status, said, work, made: files(work).map((file) => file.slice(work.length + 1)).filter((file) => file !== "watchlist.txt") })));
  });
}
const quote = (args) => (args[0] === "monitor.py" ? args.map((x) => (x === "run" ? "plan" : x)) : [...args, "--plan"]);
const each = (list, act) => Promise.all(list.map(([name, args]) => act(name, args)));

test("技能不下载也不启动别的程序，三份公用部分一样", () => {
  assert.deepEqual(SKILLS.filter((name) => existsSync(join(ROOT, "skills", name, "scripts"))).sort(), EVERY.map(([name]) => name).sort());
  const shared = Object.keys(SCRIPTS).map((name) => readFileSync(join(ROOT, "skills", name, "scripts", "dataxapi.mjs"), "utf8"));
  assert.ok(shared.every((text) => text === shared[0]));
  for (const name of SKILLS) {
    for (const file of files(join(ROOT, "skills", name))) {
      const text = readFileSync(file, "utf8");
      if (/\.mjs$/.test(file)) assert.doesNotMatch(text, /child_process/, file);
      if (/SKILL\.md$/.test(file)) assert.doesNotMatch(text, /npx|Bearer/, file);
    }
  }
});

test("没有 Key：报价、写明怎么拿 Key，只读价格，不写文件", async (t) => {
  const fake = await service(t);
  const base = `http://127.0.0.1:${fake.port}`;
  await each(EVERY, async (name, args) => {
    const got = await run(name, quote(args), { base });
    assert.equal(got.status, 0, `${name}: ${got.said}`);
    assert.match(got.said, /最多.*\$0\.\d/, name);
    assert.match(got.said, new RegExp(`https://dataxapi\\.com/zh/signin/\\?ref=skill\\.${name}\\s`), name);
    if (name !== "watch-competitors-weekly") assert.deepEqual(got.made, [], name); // 它的历史记录就在名单旁边的 data/
  });
  await each(Object.entries(SCRIPTS), async (name, args) => {
    const got = await run(name, args, { base });
    assert.equal(got.status, 2, `${name}: ${got.said}`);
    assert.match(got.said, /没有扣费/, name);
    const example = got.said.match(/zimeiti-skills\/blob\/main\/(examples\/\S+)/)?.[1];
    assert.ok(example && existsSync(join(ROOT, example)), `${name} 的样例不存在：${example}`);
    assert.deepEqual(got.made, [], name);
  });
  assert.ok(fake.asked.length > 0);
  assert.deepEqual(fake.paid(), []);
});

test("有 Key 只报价：不问收费接口", async (t) => {
  const fake = await service(t, () => ({ code: "ok", data: { balance: "1" } })); // 盯同行报价时顺带读一次余额，不花钱
  await each([...EVERY, ["wechat-history-export", ["export.mjs", "--name", "test"]], ["wechat-latest-reads", ["latest.mjs", "--names", "test", "--urls", LONG]]], async (name, args) => {
    const got = await run(name, quote(args), { base: `http://localhost:${fake.port}`, key: "secret" });
    assert.equal(got.status, 0, `${name}: ${got.said}`);
    assert.match(got.said, /最多.*\$0\.\d/, name);
  });
  assert.deepEqual(fake.paid(), []);
});

test("接口地址是写死的：环境变量改不了", async (t) => {
  const [fake, other] = [await service(t), await service(t)];
  await each(EVERY, async (name, args) => {
    const got = await run(name, quote(args), { base: `http://127.0.0.1:${fake.port}`, key: "secret", env: { DATAXAPI_API_BASE: `http://127.0.0.1:${other.port}` } });
    assert.match(got.said, /最多.*\$0\.\d/, name);
    assert.doesNotMatch(got.said, /secret/, name);
  });
  assert.ok(fake.asked.length > 0);
  assert.deepEqual(other.asked, []);
});

test("跳转到别的域名：不跟过去，那边收不到 Key", async (t) => {
  const other = await service(t);
  const fake = await service(t, () => ({ location: `http://localhost:${other.port}` }));
  await each(EVERY, (name, args) => run(name, args, { base: `http://127.0.0.1:${fake.port}`, key: "secret" }));
  for (const [name] of EVERY) assert.ok(fake.asked.some((one) => one.key === "Bearer secret" && one.source === `skill.${name}`), name);
  assert.deepEqual(other.asked, []);
});

const ok = (data, more = {}) => ({ code: "ok", data, meta: { billing: { amount: "0.02" } }, ...more });
const article = (n) => ({ id: `a${n}`, title: `第 ${n} 篇`, text: "", published_at: new Date(Date.now() - n * 36e5).toISOString(), url: LONG.replace("2667038683", String(n)), ext: { position: 1 }, author: { id: "gh_000000000000", name: "test" } });

test("导评论：照旧出表；失败的写明扣没扣费", async (t) => {
  const comment = (id, more) => ({ id, text: "好看, 想买", author: { name: "甲" }, metrics: { likes: 3, comments: 1 }, post_id: "1234567890", ...more });
  const fake = await service(t, ({ path, params }) => {
    if (path.endsWith("/replies/list")) return params.id === "c1" ? ok({ items: [comment("r1")] }) : { code: "not_found", message_zh: "没有这条评论", charged: true, amount: "0.02", retry: "no" };
    return params.cursor ? ok({ items: [comment("c2")] }, { page: { has_more: false } }) : ok({ items: [comment("c1")] }, { page: { has_more: true, next_cursor: "p2" } });
  });
  const got = await run("comments-sentiment-export", [...SCRIPTS["comments-sentiment-export"], "--out", "c.csv"], { base: `http://127.0.0.1:${fake.port}`, key: "secret" });
  assert.equal(got.status, 0, got.said);
  assert.match(got.said, /评论 2 条、回复 1 条/);
  assert.match(got.said, /本次花费 \$0\.08。/);
  assert.match(got.said, /没有这条评论（扣了 \$0\.02）/);
  const lines = readFileSync(join(got.work, "c.csv"), "utf8").split("\n");
  assert.equal(lines[0], "\ufeffpost,level,comment_id,parent_id,author,text,likes,replies,published_at,ip_location");
  assert.equal(lines.length, 4);
  assert.match(lines[1], /^1234567890,评论,c1,,甲,"好看, 想买",3,1/);
});

test("导公众号：断了用同一个编号接着翻，不多扣，也不重复写", async (t) => {
  let down = true;
  const fake = await service(t, ({ path, params, token }) => {
    if (path === "/v1/calls") return down ? null : { code: "ok", data: { charged: "0.02" } };
    if (path === "/v1/wechat/accounts/search") return ok({ items: [{ id: "gh_000000000000", name: "test" }, { id: "gh_1", name: "test 2" }] });
    if (!params.cursor) return ok({ items: [article(1), article(2)] }, { page: { has_more: true, next_cursor: "p2", cursor_expires_at: new Date(Date.now() + 36e5).toISOString() } });
    return down ? null : ok({ items: [article(2), article(3)] }, { page: { has_more: false }, meta: { billing: { amount: "0" }, replayed: true } });
  });
  const base = `http://127.0.0.1:${fake.port}`;
  const first = await run("wechat-history-export", ["export.mjs", "--name", "test"], { base, key: "secret" });
  assert.match(first.said, /原始 ID gh_000000000000/);
  assert.match(first.said, /第 2 页没取到：没等到完整的回答（扣没扣费没查到/);
  down = false;
  const again = await run("wechat-history-export", ["export.mjs", "--name", "test", "--continue"], { base, key: "secret", work: first.work });
  assert.equal(again.status, 0, again.said);
  assert.match(again.said, /表里共 3 篇/);
  assert.match(again.said, /本次花费 \$0\.02。/);
  const tokens = fake.asked.filter((one) => one.params.cursor === "p2").map((one) => one.token);
  assert.equal(tokens.length, 4);
  assert.equal(new Set(tokens).size, 1);
  assert.equal(fake.asked.filter((one) => one.path === "/v1/wechat/accounts/search").length, 1);
  const done = await run("wechat-history-export", ["export.mjs", "--name", "test", "--continue"], { base, key: "secret", work: first.work });
  assert.match(done.said, /已经翻到头了/);
});

test("公众号阅读数：按名字、按文章链接，短链接先换成长的", async (t) => {
  const fake = await service(t, ({ path, params }) => {
    if (path === "/v1/wechat/accounts/search") return ok({ items: [{ id: "gh_000000000000", name: "test" }] });
    if (path.endsWith("/articles/list")) return ok({ items: [article(1), article(500)] });
    if (path.endsWith("/articles/get")) return ok({ item: params.url.endsWith("good") ? article(3) : { ...article(4), url: params.url } });
    return ok({ item: { metrics: { views: 100, likes: 2 }, ext: { recommends: 5 } } });
  });
  const got = await run("wechat-latest-reads", ["latest.mjs", "--names", "test", "--urls", `${LONG},https://mp.weixin.qq.com/s/good,https://mp.weixin.qq.com/s/bad`, "--out", "r.csv"], { base: `http://127.0.0.1:${fake.port}`, key: "secret" });
  assert.equal(got.status, 0, got.said);
  assert.match(got.said, /1 个号，3 篇文章。本次花费 \$0\.14。/);
  assert.match(got.said, /《第 4 篇》没换到长链接.*--ids gh_000000000000/);
  const lines = readFileSync(join(got.work, "r.csv"), "utf8").split("\n");
  assert.equal(lines[0], "\ufeffaccount,account_id,published_at,position,title,views,likes,recommends,shares,favorites,comments,url");
  assert.equal(lines.length, 4);
  assert.match(lines[1], /^test,gh_000000000000,.*,第 1 篇,100,2,5,/);
});

test("表格里以 = + - @ 开头的文字按文字显示，别的照原样", async (t) => {
  const TEXTS = ["=1+1", " =1+1", "\t+SUM(1)", "-好看", "@小王 看这个", "＝1+1", "=A,\"B\"\n第二行", "\r=1", "-5", "+1.5", "第一行\r\n第二行", "买了, \"真香\"", "3-2=1", "a@b.com"];
  const same = (text) => TEXTS.indexOf(text) >= 8;
  const read = (path) => { // 一个小的 CSV 读法：引号里的逗号和换行算文字
    const rows = [[]];
    for (const [, quoted, plain, end] of readFileSync(path, "utf8").slice(1).matchAll(/(?:"((?:[^"]|"")*)"|([^",\n]*))(,|\n|$)/g)) {
      rows.at(-1).push(quoted?.replaceAll('""', '"') ?? plain);
      if (end === "\n") rows.push([]);
      if (end === "") break;
    }
    return rows.filter((row) => row.length > 1);
  };
  const fake = await service(t, ({ path, params }) => {
    if (path.endsWith("/articles/list")) return ok({ items: TEXTS.map((title, n) => ({ ...article(n + 1), title, text: title })) });
    if (path.endsWith("/comments/list")) return ok({ items: TEXTS.map((text, n) => ({ id: `${n}`, text, author: { name: text }, metrics: { likes: -1, comments: 0 } })) });
    return ok({ item: { metrics: { views: 100, likes: 2 } } });
  });
  const base = `http://127.0.0.1:${fake.port}`;
  for (const [name, columns, more] of [["wechat-latest-reads", [4], ["--per-account", "20"]], ["wechat-history-export", [5, 6], []], ["comments-sentiment-export", [4], []]]) {
    const got = await run(name, [...SCRIPTS[name], ...more, "--out", "t.csv"], { base, key: "secret" });
    assert.equal(got.status, 0, got.said);
    const rows = read(join(got.work, "t.csv")).slice(1);
    assert.equal(rows.length, TEXTS.length, name);
    for (const column of columns) assert.deepEqual(rows.map((row) => row[column]), TEXTS.map((text) => (same(text) ? text : `'${text}`)), name);
    if (name === "comments-sentiment-export") assert.ok(rows.every((row) => row[6] === "-1"));
    if (name === "wechat-history-export") assert.match(got.said, new RegExp(`表里共 ${TEXTS.length} 篇`));
  }
});

test("过了上限不跑；余额不够马上停", async (t) => {
  const fake = await service(t, () => ({ code: "insufficient_balance", message_zh: "余额不够", charged: false, retry: "after_fix", top_up_url: "https://example.com/top-up" }));
  const base = `http://127.0.0.1:${fake.port}`;
  await each(Object.entries(SCRIPTS), async (name, args) => {
    const got = await run(name, [...args, "--max-spend", "0.01"], { base, key: "secret" });
    assert.equal(got.status, 2, `${name}: ${got.said}`);
  });
  assert.deepEqual(fake.paid(), []);
  await each(Object.entries(SCRIPTS), async (name, args) => assert.match((await run(name, args, { base, key: "secret" })).said, /余额不够 https:\/\/example\.com\/top-up（没扣费）/, name));
  assert.equal(fake.paid().length, 3);
});
