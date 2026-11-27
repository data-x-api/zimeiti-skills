// 不联网的检查：node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = readdirSync(join(ROOT, "skills")).filter((name) => statSync(join(ROOT, "skills", name)).isDirectory());
const NEVER = /tikhub|scrapecreators|scrape creators|rnote\.dev|twitterapi\.io|justoneapi|just one api|极致了|okdata|socialdatax|上游|供应商|转售|退款|refund|失败率|\bsuppliers?\b/i;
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

test("公开文字里没有不该出现的词", () => {
  for (const file of files(ROOT).filter((path) => !path.includes(`${join(ROOT, ".git")}`) && !path.endsWith(".test.mjs"))) {
    assert.doesNotMatch(readFileSync(file, "utf8"), NEVER, file);
  }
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
