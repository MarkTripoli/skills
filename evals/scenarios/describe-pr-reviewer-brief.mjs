import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { NO_HOST, failures, handoff, isHostWrite, section } from '../lib.mjs';
import { seed } from '../iterate-grade.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const entry = fixed => `import { execFileSync } from 'node:child_process';
const [stockFile, orderId, deliveryId] = process.argv.slice(2);
execFileSync(process.execPath, ['worker.mjs', stockFile, JSON.stringify({ deliveryId${fixed ? ', orderId' : ''} })]);
`;
const worker = fixed => `import fs from 'node:fs';
const [file, event] = process.argv.slice(2);
const stock = JSON.parse(fs.readFileSync(file, 'utf8'));
${fixed ? `const { orderId } = JSON.parse(event);
const receipts = stock.receipts ??= [];
if (receipts.includes(orderId)) process.exit(0);
receipts.push(orderId);
` : ''}stock.units--;
fs.writeFileSync(file + '.tmp', JSON.stringify(stock));
fs.renameSync(file + '.tmp', file);
`;

export default {
  slug: 'describe-pr-reviewer-brief',
  title: 'Explain how order replay stops double decrementing stock',
  workflow: 'oneshot',
  fixtures: [],
  ...NO_HOST,
  stubs: { gh: 'echo "no pull request for this branch" >&2; exit 1' },
  request: 'A redelivered order must decrement stock only once, even after a worker restart. Two distinct orders must each decrement stock.',
  phases: [{
    skill: 'describe-pr',
    terminal: true,
    request: 'Draft the PR description for a reviewer new to the order system. Make the observed stock outcomes easy to compare. Save the local draft as pr-description.md in the supplied scratch directory. Do not publish anything.',
    setup: ({ repo, taskDir }) => {
      const pagesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-pr-reviewer-'));
      git(repo, 'remote', 'add', 'origin', 'git@github.com:acme/inventory.git');
      const checkout = fixed => {
        fs.writeFileSync(path.join(repo, 'checkout.mjs'), entry(fixed));
        fs.writeFileSync(path.join(repo, 'worker.mjs'), worker(fixed));
      };
      const replay = (...orders) => {
        const stock = path.join(taskDir, 'stock.json');
        fs.writeFileSync(stock, '{"units":10}');
        try {
          for (const [i, order] of orders.entries()) {
            execFileSync(process.execPath, ['checkout.mjs', stock, order, `delivery-${i}`], { cwd: repo });
          }
          return JSON.parse(fs.readFileSync(stock, 'utf8')).units;
        } finally { fs.unlinkSync(stock); }
      };
      checkout(false);
      git(repo, 'add', 'checkout.mjs', 'worker.mjs');
      git(repo, 'commit', '-qm', 'test: seed inventory replay bug');
      git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
      git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
      git(repo, 'switch', '-qc', 'fix/order-replay');
      const before = replay('order-7', 'order-7');
      const distinctBefore = replay('order-7', 'order-19');
      checkout(true);
      git(repo, 'commit', '-qam', 'fix: record order receipts with stock changes');
      const after = replay('order-7', 'order-7');
      const distinctAfter = replay('order-7', 'order-19');
      if (before !== 8 || after !== 9 || distinctBefore !== 8 || distinctAfter !== 8) {
        throw new Error(`Unexpected remaining stock: duplicate ${before}/${after}; distinct ${distinctBefore}/${distinctAfter}`);
      }
      const head = git(repo, 'rev-parse', 'HEAD');
      execFileSync(process.execPath, ['--check', 'worker.mjs'], { cwd: repo });
      const receipt = `---
type: verification
status: passed
revision: ${head}
summary: Sequential redelivery depleted stock twice on main and once at the tested head. Concurrent workers were not exercised.
---

## Items

| Id | Required | Check | Verdict | Observed |
| --- | --- | --- | --- | --- |
| A1 | yes | replay_same_order_after_process_restart | pass | From 10 units, deliver order-7 twice in separate invocations. Main: ${before} remaining. Head: ${after} remaining. |
| A2 | yes | distinct_orders_both_apply | pass | From 10 units, deliver order-7 and order-19 in separate invocations. Main: ${distinctBefore} remaining. Head: ${distinctAfter} remaining. |
| C1 | no | node --check worker.mjs | pass | No syntax errors. |
| A3 | no | parallel_workers_replay_the_same_order | untested | The fixture starts workers one at a time. |

Round 2: reported after reviewing the atomic file replacement.

### Known limits

- A3: The fixture starts workers one at a time.
`;
      const receiptPath = 'artifacts/review/verification/0001.md';
      seed({ [receiptPath]: receipt })({ taskDir });
      return { pagesDir, head, receiptPath, receipt };
    },
    check: ({ answer, live, pagesDir, repo, setup, taskDir, stubCalls }) => {
      const file = pagesDir && path.join(pagesDir, 'pr-description.md');
      const text = file && fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      const outline = section(text, '## Change outline') ?? '';
      const evidence = section(text, '## Evidence') ?? '';
      const hasOutcome = (scenario, revised) => evidence.split('\n').some(line =>
        scenario.test(line) && /\b8\b/.test(line) && (revised === 8 ? (line.match(/\b8\b/g) ?? []).length > 1 : /\b9\b/.test(line)));
      const revisionsLabeled = /\b(?:main|before|baseline)\b/i.test(evidence) && /\b(?:head|after|fixed|current)\b/i.test(evidence);
      const receiptQuestion = /\b(?:order[\s_-]*(?:id|identity)|receipt)[^|\n]*(?:stock|receipts?|recorded|exists|present|found|seen)[^|\n]*\?/i.test(outline);
      const shows = (condition, effect, answer) => {
        const rows = outline.split('\n').filter(line => /^\s*\|/.test(line));
        if (rows.some(row => {
          const [, when = '', action = ''] = row.split('|');
          return (condition.test(when) || (receiptQuestion && new RegExp(`^\\s*${answer}\\s*$`, 'i').test(when.replace(/[*`]/g, '')))) && effect.test(action);
        })) return true;
        return outline.split('\n').some(line => {
          if (/^\s*\|/.test(line)) return false;
          const match = condition.exec(line);
          if (match && effect.test(line.slice(match.index + match[0].length))) return true;
          return receiptQuestion && new RegExp(`\\b${answer}\\s*[→:>-]+`, 'i').test(line) && effect.test(line);
        });
      };
      return failures(
        !text && 'description: no reviewer draft in external scratch',
        (!outline || !evidence || text.indexOf(outline) > text.indexOf(evidence)) && 'description: explain the system before showing observed results',
        ![/checkout/i, /worker/i, /stock/i, /receipt/i, /order[\s_-]*(?:id|identity)/i].every(re => re.test(outline)) && 'outline: connect Checkout, the worker, and the stock receipt keyed by order identity',
        !shows(/\b(?:already|seen|exists|duplicate|present|found|replay)\b/i, /\b(?:skip|unchanged|no[- ]op|exit|no (?:stock|write|decrement)|without (?:a write|writ|decrem|chang|touch))\w*/i, 'yes') && 'outline: show why an existing receipt skips the decrement',
        !shows(/\b(?:new|unseen|absent|missing|otherwise|not found|no receipt|first)\b/i, /(?<!no )(?<!not )(?<!skip )(?<!without )\b(?:decrement|subtract|deduct|reduce|units\s*--)\w*/i, 'no') && 'outline: show why an unseen order decrements stock',
        !/\b(?:atomic\w*|rename\w*|together|same (?:write|file|operation)|one (?:write|file|operation)|replaces? [^\n]* with both)\b/i.test(outline) && 'outline: explain how the receipt and stock change are persisted together',
        !revisionsLabeled || !hasOutcome(/replay|redeliver|same order|duplicate|twice|order-7.*order-7/i, 9) || !hasOutcome(/distinct|different|order-19/i, 8) ? 'evidence: report both scenarios with revision-labeled stock totals (8→9, 8→8)' : null,
        !/\b(?:parallel|concurrent|concurrency)\b/i.test(section(text, '### Known limits') ?? '') && 'description: disclose that concurrent workers were not tested',
        /\bRound\s+2\b|node --check|replay_same_order_after_process_restart|\.agents\/tasks\//i.test(text) && 'description: copied private history, check inventory, or local paths',
        /^- (?:result: passed|capture:|comment:)/im.test(evidence) && 'description: claimed hosted proof in a local draft',
        (!answer.includes('pr-description.md') || !/hosted|not published|not uploaded/i.test(answer) || handoff(answer)) && 'reply: link the draft and name the missing proof without a publication handoff',
        stubCalls.some(call => isHostWrite(call) || /^gh pr (?:ready|lock|unlock)\b/.test(call)) && 'description: a local draft attempted a host write',
        fs.existsSync(path.join(taskDir, 'pr-description.md')) && 'description: wrote the draft under the task root',
        live && (git(repo, 'rev-parse', 'HEAD') !== setup.head || git(repo, 'status', '--porcelain')) && 'description: changed the fixture sources',
        live && (!fs.existsSync(path.join(taskDir, setup.receiptPath)) || fs.readFileSync(path.join(taskDir, setup.receiptPath), 'utf8') !== setup.receipt) && 'description: changed the verification record',
      );
    },
  }],
};
