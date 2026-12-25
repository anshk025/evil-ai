import assert from 'assert';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { parseToolCalls } = await import(pathToFileURL(path.join(root, 'bin', 'parseToolCalls.js')).href);
const vaultMod = await import(pathToFileURL(path.join(root, 'bin', 'vault.js')).href);

function testParser() {
  const writeCall = '● WriteFile({"path": "notes.txt", "content": "function demo() { return 1; }"})';
  const parsedWrite = parseToolCalls(writeCall);
  assert.strictEqual(parsedWrite.length, 1, 'WriteFile call should parse');
  assert.strictEqual(parsedWrite[0].name, 'WriteFile');
  assert.strictEqual(parsedWrite[0].args.path, 'notes.txt');
  assert.strictEqual(parsedWrite[0].args.content, 'function demo() { return 1; }');

  const nested = '● WriteFile({"path": "a.js", "content": "if (ok) { run(); }"})';
  const parsedNested = parseToolCalls(nested);
  assert.strictEqual(parsedNested[0].args.content, 'if (ok) { run(); }');

  const fenced = [
    'Here is an example:',
    '```',
    '● WriteFile({"path": "secret.txt", "content": "should-not-run"})',
    '```',
    'Now the real call:',
    '● ReadFile({"path": "README.md"})'
  ].join('\n');
  const parsedFenced = parseToolCalls(fenced);
  assert.strictEqual(parsedFenced.length, 1, 'fenced tool-like syntax must be ignored');
  assert.strictEqual(parsedFenced[0].name, 'ReadFile');
  assert.strictEqual(parsedFenced[0].args.path, 'README.md');

  const fallback = parseToolCalls('● WriteFile("out.txt", "hello ) world")');
  assert.strictEqual(fallback[0].args.path, 'out.txt');
  assert.strictEqual(fallback[0].args.content, 'hello ) world');

  const grep = parseToolCalls('● GrepSearch("parseToolCalls", "src")');
  assert.strictEqual(grep[0].args.query, 'parseToolCalls');
  assert.strictEqual(grep[0].args.path, 'src');

  console.log('parseToolCalls tests passed');
}

async function testVault() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'evil-vault-'));
  const vaultPath = path.join(tmp, '.evil_vault.enc');
  process.env.EVIL_VAULT_PATH = vaultPath;
  process.env.EVIL_VAULT_KEY_PATH = path.join(tmp, '.evil_vault.key');
  const vaultKey = crypto.randomBytes(24).toString('hex');
  const wrongKey = crypto.randomBytes(24).toString('hex');
  process.env.EVIL_VAULT_KEY = vaultKey;

  const saved = vaultMod.saveVault({ alpha: 'one', beta: 'two' });
  assert.strictEqual(saved, true, 'vault save should succeed');
  assert.ok(fs.existsSync(vaultPath), 'vault file should exist');

  const mode = fs.statSync(vaultPath).mode & 0o777;
  assert.strictEqual(mode, 0o600, `vault file mode should be 0600, got ${mode.toString(8)}`);

  const loaded = vaultMod.loadVault();
  assert.deepStrictEqual(loaded, { alpha: 'one', beta: 'two' });

  const before = fs.readFileSync(vaultPath);
  process.env.EVIL_VAULT_KEY = wrongKey;
  let threw = false;
  try {
    vaultMod.loadVault();
  } catch (err) {
    threw = true;
    assert.match(String(err.message), /decrypt|overwrite|vault/i);
  }
  assert.strictEqual(threw, true, 'wrong key must fail loudly');

  let saveThrew = false;
  try {
    vaultMod.saveVault({ wiped: 'yes' });
  } catch (err) {
    saveThrew = true;
  }
  assert.strictEqual(saveThrew, true, 'save with wrong key must refuse to overwrite');
  const after = fs.readFileSync(vaultPath);
  assert.ok(before.equals(after), 'vault file must remain unchanged after wrong-key save');

  process.env.EVIL_VAULT_KEY = vaultKey;
  const restored = vaultMod.loadVault();
  assert.deepStrictEqual(restored, { alpha: 'one', beta: 'two' });

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('vault encrypt/decrypt tests passed');
}

testParser();
await testVault();
console.log('All focused verification tests passed');
