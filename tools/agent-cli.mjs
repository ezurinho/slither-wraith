#!/usr/bin/env node
// Repo agent CLI for slither-wraith. It imports the same pure core that is
// built into the userscript (src/agent.js) and adds the Node checks and
// actions: version lines, build freshness, script syntax, checksums, line
// endings, secrets, source layout, CI pins, workflow timeouts, permissions,
// safety and concurrency, the .gitignore patterns, changelog entry, README
// truth, agent docs, English check, memory validity, unit tests and CI state.
//
//   node tools/agent-cli.mjs run [--dry-run] [--json]
//   node tools/agent-cli.mjs status [--json]
//   node tools/agent-cli.mjs reset-memory [--json]
//   --root <dir>  run against another checkout (used by the tests)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import core from '../src/agent.js';

const require = createRequire(import.meta.url);
const build = require('./build.js');
const CLI_PATH = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(CLI_PATH), '..');
const MEMORY_FILE = path.join('.agent', 'memory.json');
const REPORT_FILE = path.join('.agent', 'check-report.md');
const TEST_CACHE_MS = 30 * 60 * 1000;
const CI_CACHE_MS = 10 * 60 * 1000;
const CI_REPO = 'ezurinho/slither-wraith';
const META_UPDATE_URL = 'https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.meta.js';
const META_DOWNLOAD_URL = 'https://github.com/ezurinho/slither-wraith/releases/latest/download/slither-wraith.user.js';
const META_MATCHES = ['*://slither.io/*', '*://www.slither.io/*', '*://slither.com/*', '*://www.slither.com/*'];
const STANDARD_SCRIPTS = {
  build: 'node tools/build.js',
  check: 'node --check slither-wraith.user.js && node tools/build.js --check && node --test tests/*.test.js',
  'test:e2e': 'node tools/browser-e2e.js',
  'test:domains': 'node tools/domains-check.js',
};
const DOC_LINK_FILES = ['README.md', 'CHANGELOG.md', 'SECURITY.md', path.join('docs', 'PANEL.md')];
const PACKAGE_META = {
  name: 'slither-wraith',
  license: 'MIT',
  author: 'ezurinho',
  repositoryType: 'git',
  repositoryUrl: 'git+https://github.com/ezurinho/slither-wraith.git',
  nodeEngine: '>=22',
};
const RESEARCH_COVER_FROM = '6.75.0';
const WORKFLOW_CONCURRENCY_BLOCK = [
  'concurrency:',
  '  group: check-${{ github.ref }}',
  '  cancel-in-progress: true',
];
const GITIGNORE_REQUIRED = ['node_modules/', '.agent/memory.archive-*.json', '.agent/check-report.md', '*.log', '*.tmp'];

// Words and characters that only show up when a Spanish leftover slips in.
const SPANISH_CHARS = /[¿¡ñáéíóúü]/i;
const SPANISH_WORDS = /\b(hola|gracias|español|configuración|información|búsqueda|también|aquí|así|más|sólo|está|están|pero|porque|cuando|donde|desde|hasta|entre|sobre|para|que|por|una|esto|esta|todo|nada|siempre|nunca|ahora|bueno|buena|nuevo|nueva|hacer|puede|debe|tiene|hace|todos|todas|otro|otra|mismo|misma|fue|decir|saber|querer|llegar|pasar|quedar|poner|parecer|creer|hablar|llevar|dejar|seguir|encontrar|venir|pensar|salir|volver|tomar|conocer|vivir|sentir|tratar|mirar|contar|empezar|esperar|buscar|existir|entrar|trabajar|escribir|perder|producir|ocurrir|entender|pedir|recibir|recordar|terminar|permitir|aparecer|conseguir|comenzar|suponer|cambiar|presentar|crear|abrir|considerar|acabar|convertir|ganar|formar|traer|partir|morir|aceptar|realizar|necesitar|resultar|caer|mantener|archivo|carpeta|ventana|usuario|informe|ejecutar|prueba|pruebas|versión|número|página|título|diseño|año|día|días|hoy|ayer|mañana|semana|hora|minuto|segundo|jugar|juego|puntuación|mejor|peor|grande|pequeño|rápido|lento|fácil|difícil|abierto|cerrado|encendido|apagado|arriba|abajo|izquierda|derecha|centro|lista|listo|hecho|fallo|aviso|texto|palabra|frase|línea|punto|guion|signo|símbolo|fondo|borde|sombra|fuente|tamaño|ancho|alto|bajo|largo|corto|claro|oscuro|blanco|negro|rojo|verde|azul|amarillo|naranja|morado|rosa|gris|marrón)\b/i;

const README_AGENT_SECTION = [
  '## Repo agent',
  '',
  'This repo has one small autonomous agent. It has no LLM and is not a chatbot.',
  'It runs the same loop as the other ezurinho repos:',
  '',
  '1. **Observe**: read the version lines, the build, the script syntax',
  '   (`script_syntax`), the userscript header (`userscript_meta`), `SHA256SUMS.txt`,',
  '   line endings, trailing spaces (`whitespace`), the `.gitignore` patterns',
  '   (`gitignore`), secrets, the README',
  '   source layout (`source_layout`), the relative doc links (`docs_links`), the',
  '   CI action pins (`ci_pins`), the package scripts (`package_scripts`), the',
  '   workflow timeouts (`workflow_timeouts`), top-level permissions',
  '   (`workflow_permissions`), workflow safety (`workflow_safety`) and',
  '   workflow concurrency (`workflow_concurrency`), the',
  '   changelog entry, the docs, the English check, the memory file, the CI',
  '   workflows and the unit tests. Focused or skipped tests are reported by',
  '   `test_focus`, missing tool files named in the docs or workflows by',
  '   `tool_paths`, the release workflow steps by `release_workflow`, the CI',
  '   workflow steps by `check_workflow`, the CHANGELOG headings by',
  '   `changelog_format`, the newest CHANGELOG versions by `docs_research`',
  '   (their research notes) and the research note index by `research_notes`.',
  '   The package metadata is checked by `package_meta`. Every',
  '   text file is read once per cycle, and `tests_ms` and',
  '   `checks_ms` split how long the test run and the checks took. A',
  '   passing test result is kept in memory with a file fingerprint for up to',
  '   30 minutes, and a fresh CI lookup is kept in `ci_cache` for 10 minutes.',
  '2. **Decide**: score the real actions with simple rules. The score is',
  '   `base * (0.25 + 0.75 * rate)`, where `rate` is the learned success rate',
  '   blended from the context rate (55%), the recent rate for the same scope',
  '   (30%, or the kind recent rate until that scope has outcomes) and',
  '   the kind rate (15%). The best allowed action is picked by its UCB score',
  '   (the score plus a small exploration bonus from the time-decayed tries),',
  '   so a close, uncertain action still gets a fair chance. The bonus is scaled',
  '   by the action scope hit rate (`exploreScaleFor`): a scope that keeps',
  '   failing explores more and a winning scope exploits more (x1.25 at a 0% hit',
  '   rate, x1.0 at 50%, x0.75 at 100%), falling back to the kind and then to',
  '   the overall hit rate (`explore_scale`). The cycle report adds',
  '   `chosen_margin` (the UCB score gap to the runner-up) and',
  '   `chosen_explore_scale`. A',
  '   one-strike',
  '   action (one failure, not blocked yet) loses a small part of its score',
  '   (`cautionPenalty`, 15% for one failure), so a healthy action',
  '   can go first and the failing one is not blocked by a quick retry. The',
  '   caution fades with wall-clock age (3 day half-life), so an old one-off',
  '   failure does not keep a fresh try down forever. A scope on a win streak',
  '   of 2 or more gets a small momentum bonus (`momentumBonus`, 1% per extra',
  '   win, up to 2 steps) that fades with age too, and the cycle report adds',
  '   `chosen_momentum`. A scope whose block cooldown has ended gets a small',
  '   retry bonus (`retryBonus`, 5%) so the agent tries it again; a fresh',
  '   failure re-blocks it, a win clears it, and the cycle report adds',
  '   `chosen_retry`.',
  '3. **Act**: run the best action that is not blocked. When the top action is',
  '   blocked, the agent explores the next allowed action and records that in the',
  '   cycle report. Actions only fix repo files (sync the version lines, rebuild',
  '   the bundle, refresh checksums, fix the README version or test count, repair',
  '   the memory, prune old memory, fix the agent docs, fix the CI Node version,',
  '   fix line endings, fix trailing spaces with `fix_whitespace`, fix the',
  '   changelog top entry, fix the README source layout with `fix_source_layout`,',
  '   fix the `.gitignore` patterns with `fix_gitignore`, fix a moved doc link',
  '   with `fix_docs_links`, fix a tool path extension with',
  '   `fix_tool_paths`, fix workflow timeouts with',
  '   `fix_workflow_timeouts`, fix the check workflow concurrency with',
  '   `fix_workflow_concurrency`, fix the userscript',
  '   update URLs with `fix_meta_urls`, add a missing standard package script',
  '   with `fix_package_scripts`, fix package metadata with `fix_package_meta`,',
  '   write a check report). Nothing is',
  '   destructive and nothing is published.',
  '4. **Learn**: save every result in `.agent/memory.json`. A win raises the',
  '   action rate and clears its failure streak. Two failures in a row for the',
  '   same action and scope block it. A blocked action waits for a cooldown',
  '   (6 hours, then longer after repeated failures) before it can be tried',
  '   again, and a success clears the block. A blocked entry keeps the failure',
  '   `detail`, and status shows it next to the `left_ms` left on every blocked',
  '   action and a confidence score, a',
  '   Wilson 95% lower bound (`low_bound`) and the `win_streak` for every action',
  '   kind and context, the rates for each context, the recent hit rate over the',
  '   newest outcomes and the `hit_trend` (up, down or flat), the `last_ok` and',
  '   `last_fail` time and the `last_ok_detail` and `last_fail_detail` for every',
  '   kind and context, the `explore_scale` overall',
  '   and per scope, and a',
  '   time-aware',
  '   `time_rate` that fades old outcomes (3 day half-life). Every block and',
  '   recovery is counted per kind and context (`blocks` and `recoveries`),',
  '   and status shows the `momentum` bonus, the retry bonus, the block count',
  '   and the recovery count too. Idle cycles still',
  '   record the last observation in memory.',
  '',
  'The same core (`src/agent.js`) runs inside the userscript and shows one line',
  'in the panel (`agent: <last decision> · hit rate NN% (wins/tries) · N blocked`).',
  'The browser copy keeps its memory in `localStorage["sl.agent"]` with the same',
  'schema; it only repairs or prunes its own memory or drops a stale saved update.',
  '',
  '```sh',
  'node tools/agent-cli.mjs run             # one cycle: observe, decide, act, learn',
  'node tools/agent-cli.mjs run --dry-run   # observe and decide only, no writes',
  'node tools/agent-cli.mjs run --json      # the full cycle report as JSON',
  'node tools/agent-cli.mjs status          # hit rate, per-kind stats, confidence, blocked, last result',
  'node tools/agent-cli.mjs reset-memory    # archive memory and start fresh',
  '```',
  '',
  'Memory file: `.agent/memory.json` (schema version 1: `stats`, `contexts`,',
  '`blocked`, `history`, `last_observation`, `test_cache`, `ci_cache`). The',
  '`line_endings` check keeps LF line endings and `fix_line_endings` converts',
  'CRLF files back to LF. The `secrets` check scans repo text for token-like',
  'strings and reports only the file and line. The `changelog_entry` check',
  'keeps the top CHANGELOG entry on the current version and date. The',
  '`source_layout` check keeps the README Source layout table on every `src/`',
  'file and `fix_source_layout` repairs it. The `ci_pins` check keeps every',
  'workflow action pinned to a full commit SHA. The `script_syntax` check',
  'parses the built userscript without running it, and the',
  '`workflow_timeouts` check keeps `timeout-minutes` on every workflow job',
  'with `fix_workflow_timeouts` to add a safe 15 minute default. The',
  '`workflow_permissions` check requires a top-level `permissions` block and',
  'writes a check report when it is missing. The `workflow_safety` check reports',
  'a `pull_request_target` trigger or a `github.event` value used straight in a',
  'run line. The `docs_links` check keeps every relative link in the docs on an',
  'existing file: `fix_docs_links` rewrites a broken link when exactly one file',
  'in the repo has that file name, otherwise it writes a check report. The',
  '`package_scripts` check',
  'keeps the standard npm scripts and every `npm run` command in the docs and',
  'workflows defined, and `fix_package_scripts` only adds a missing standard',
  'script. The `test_focus` check reports focused or skipped tests in `tests/`.',
  'The `tool_paths` check reports `node tools/<file>` commands in the docs,',
  'workflows and npm scripts that point to a missing file, and `fix_tool_paths`',
  'rewrites one when the same tool exists with the other extension (.js or',
  '.mjs). The `release_workflow`',
  'check reports a `release.yml` that lost the tag check, the build, the tests,',
  'the checksum check or one of the three release assets. The `check_workflow`',
  'check reports a `check.yml` that lost a trigger, the build, the tests, the',
  'build diff check, e2e or domains. The `changelog_format` check reports a',
  'CHANGELOG heading that is malformed, a bad date, a duplicate version or an',
  'entry out of order. The `docs_research` check reports a recent CHANGELOG',
  'version without its `docs/research/round-<version>.md` note. The',
  '`research_notes` check reports a research note that does not name its',
  'version or a recent CHANGELOG version without its note. The `package_meta`',
  'check reports a stale package.json name, license, author, repository,',
  'engines or private field, and `fix_package_meta` repairs them.',
  'The `userscript_meta` check keeps the header update and download',
  'URLs on this repo\'s release files and `fix_meta_urls` repairs them; a missing',
  'header key writes a check report. The `whitespace` check keeps text files',
  'free of trailing spaces and makes sure each file ends with a newline, and',
  '`fix_whitespace` cleans them. The `gitignore` check keeps `node_modules/`,',
  '`.agent/memory.archive-*.json`, `.agent/check-report.md`, `*.log` and `*.tmp`',
  'in `.gitignore`, and `fix_gitignore` adds only the missing lines. Report line example:',
  '`agent: fix README version and test count · hit rate 67% (4/6) · 1 blocked`.',
  '',
].join('\n');

const PANEL_AGENT_SECTION = [
  '## repo agent line',
  '',
  '`.sob-agent` sits above the footer in the panel and stays visible in simple',
  'and advanced mode on every tab. It reads the repo agent memory in',
  '`localStorage["sl.agent"]` and shows one line:',
  '`agent: <last decision> · hit rate NN% (wins/tries) · N blocked`.',
  'The line has its own ledger style: a thin accent bar, a status dot and',
  'monospace numbers, and it follows every skin including light and rgb. The',
  'browser agent runs one cycle on boot; when there is nothing to fix it says',
  '`nothing to do` and still saves the last observation in memory. Its checks',
  'are `storage`, `memory_valid`, `memory_health`, `update_stage` and',
  '`panel_mounted`; its actions are `repair_memory`, `prune_memory` and',
  '`drop_stale_update`. `memory_health` flags expired blocks or a long history,',
  'and `prune_memory` cleans them. The same core is `src/agent.js`; the Node CLI',
  'is `tools/agent-cli.mjs`. A blocked action waits for a cooldown (6 hours,',
  'then longer after repeated failures), status shows a confidence score, a',
  'Wilson 95% lower bound (`low_bound`) and the `win_streak` for every kind and',
  'context, and decisions add a UCB exploration bonus with time-decayed tries',
  'and a caution penalty (`cautionPenalty`, 15%) after one failure that fades',
  'with age (3 day half-life). Status also shows a time-aware',
  '`time_rate` per kind and context, the recent hit rate and the `hit_trend`.',
  'The CLI adds the `source_layout` check',
  '(with `fix_source_layout`), the `docs_links` check for relative doc links',
  '(with `fix_docs_links`),',
  'the `ci_pins` check for pinned workflow actions,',
  'the `script_syntax` check that parses the built userscript without running',
  'it, the `workflow_timeouts` check (with `fix_workflow_timeouts`), the',
  '`workflow_permissions` check, the `workflow_safety` check, the',
  '`package_scripts` check (with `fix_package_scripts`), the `test_focus` check,',
  'the `tool_paths` check (with `fix_tool_paths`), the `release_workflow` check,',
  'the `check_workflow` check, the `changelog_format` check, the `docs_research`',
  'check, the `research_notes` check, the `package_meta` check (with',
  '`fix_package_meta`), the `workflow_concurrency` check (with',
  '`fix_workflow_concurrency`),',
  'the `userscript_meta` check (with `fix_meta_urls`), the `whitespace` check',
  '(with `fix_whitespace`) and the `gitignore` check (with `fix_gitignore`).',
  'The UCB bonus is scaled by the action scope hit rate',
  '(`exploreScaleFor`), falling back to the overall hit rate (`explore_scale`),',
  'the cycle report adds `chosen_margin`, `chosen_explore_scale`,',
  '`chosen_momentum` and `chosen_retry`, a blocked entry keeps the failure detail, and',
  'status splits observation time into `tests_ms` and',
  '`checks_ms`, shows `left_ms` for each blocked action, the `last_ok` and',
  '`last_fail` time and the `last_ok_detail` and `last_fail_detail` per kind and',
  'context. A scope on a win streak of 2 or more gets a small `momentumBonus`',
  'that fades with age, a scope whose block cooldown has ended gets a small',
  '`retryBonus` so the agent tries it again, and memory and status count every',
  'block and recovery as `blocks` and `recoveries`. Report line example:',
  '`agent: fix README version and test count · hit rate 67% (4/6) · 1 blocked`.',
  '',
].join('\n');

const SECURITY_AGENT_LINE = [
  '- The repo agent line reads and writes its own memory in',
  '  `localStorage["sl.agent"]` (same schema as `.agent/memory.json`). In the',
  '  browser it only checks local state: storage, memory shape, memory health,',
  '  a staged update and the mounted panel. It can reset or prune its own',
  '  memory or drop an invalid staged update; it sends no network request and',
  '  touches no game value. The Node CLI (`tools/agent-cli.mjs`) works only on',
  '  repo files, never publishes a release and never touches secrets. Its',
  '  `secrets` check scans repo text for token-like strings and reports only',
  '  the file and line, never the value. Its `line_endings` check keeps LF line',
  '  endings and `fix_line_endings` converts CRLF files back to LF. Its',
  '  `source_layout` check keeps the README Source layout table on every src',
  '  file, and its `ci_pins` check keeps every workflow action pinned to a full',
  '  commit SHA. Its `script_syntax` check parses the built userscript with',
  '  `vm.Script` and never runs it. Its `workflow_timeouts` check keeps',
  '  `timeout-minutes` on every workflow job and `fix_workflow_timeouts` only',
  '  adds a safe 15 minute default. Its `workflow_permissions` check requires a',
  '  top-level `permissions` block and only writes a check report, so a workflow',
  '  token is never widened. Its `workflow_safety` check only reports a',
  '  `pull_request_target` trigger or a `github.event` value used in a run line.',
  '  Its `docs_links` check reports relative links in the docs that point to a',
  '  missing file, and `fix_docs_links` only rewrites such a link when exactly',
  '  one file in the repo has that file name. Its `package_scripts` check keeps the standard npm scripts',
  '  and the commands named in the docs defined, and `fix_package_scripts` only',
  '  adds a missing standard script and never overwrites an existing one. Its',
  '  `test_focus` check only reports focused or skipped tests in `tests/`. Its',
  '  `tool_paths` check only reports `node tools/<file>` commands that point to',
  '  a missing file, and `fix_tool_paths` only rewrites one when the same tool',
  '  exists with the other extension (.js or .mjs). Its `release_workflow` check',
  '  only reports a `release.yml`',
  '  that lost the tag check, the build, the tests, the checksums check or one of',
  '  the three assets. Its `check_workflow` check only reports a `check.yml` that',
  '  lost a trigger, the build, the tests, the build diff check, e2e or domains.',
  '  Its `changelog_format` check only reports malformed, dated wrong, duplicated',
  '  or out-of-order CHANGELOG headings. Its `docs_research` check only reports',
  '  a recent CHANGELOG version without its research note, and only writes a',
  '  check report. Its `research_notes` check only reports a research note that',
  '  does not name its version or a recent CHANGELOG version without its note.',
  '  Its `package_meta` check only reports stale package.json metadata, and',
  '  `fix_package_meta` only rewrites the name, license, author, repository,',
  '  engines and private fields. Its `workflow_concurrency` check requires a',
  '  `concurrency` block in `check.yml` that cancels stale runs on the same ref,',
  '  and only reports a `release.yml` that cancels a running release;',
  '  `fix_workflow_concurrency` only adds or rewrites that `check.yml` block. Its',
  '  `gitignore` check only reports missing `.gitignore` patterns, and',
  '  `fix_gitignore` only adds the missing ignore lines; it never removes a line.',
  '  Its `userscript_meta` check keeps the header update and download URLs on',
  '  this repo\'s release files and `fix_meta_urls` only rewrites those two',
  '  lines. Its `whitespace` check only trims trailing spaces and adds a missing',
  '  final newline with `fix_whitespace`. It caches a passing test run',
  '  (`test_cache`) and the last CI run (`ci_cache`) in memory to skip slow work.',
  '  A blocked action waits for a cooldown (6 hours, then longer after repeated',
  '  failures) before it can be tried again, decisions add a UCB exploration',
  '  bonus with time-decayed tries, scaled by the action scope hit rate',
  '  (`exploreScaleFor`) with a fallback to the overall hit rate',
  '  (`explore_scale`), a blocked entry keeps the failure detail, and a',
  '  one-strike action loses a small part',
  '  of its score (`cautionPenalty`) that fades with age. The status adds a',
  '  time-aware `time_rate`, a Wilson 95% lower bound (`low_bound`), the',
  '  `win_streak` and the recent hit rate with `hit_trend`. Status splits the',
  '  last observation time into `tests_ms` and `checks_ms`, shows `left_ms`',
  '  for each blocked action, the `last_ok` and `last_fail` time and the',
  '  `last_ok_detail` and `last_fail_detail` per kind and context. The cycle',
  '  report adds `chosen_margin`, `chosen_explore_scale`, `chosen_momentum` and',
  '  `chosen_retry`; a scope on a win streak of 2 or more gets a small',
  '  `momentumBonus` that fades with age, a scope whose block cooldown has ended',
  '  gets a small `retryBonus` for one retry, and `blocks` and `recoveries`',
  '  count every block and recovery per kind and context.',
  '',
].join('\n');

const README_AGENT_NOTES = [
  { token: 'node tools/agent-cli.mjs run', label: 'README has no CLI run command', text: '- `node tools/agent-cli.mjs run` runs one observe, decide, act and learn cycle.' },
  { token: 'node tools/agent-cli.mjs status', label: 'README has no CLI status command', text: '- `node tools/agent-cli.mjs status` shows per-kind rate, confidence, time rate, streak and contexts.' },
  { token: 'node tools/agent-cli.mjs reset-memory', label: 'README has no CLI reset-memory command', text: '- `node tools/agent-cli.mjs reset-memory` archives memory and starts fresh.' },
  { token: '.agent/memory.json', label: 'README has no memory path', text: '- Memory file: `.agent/memory.json`.' },
  { token: 'agent:', label: 'README has no report line example', text: '- Report line example: `agent: fix README version and test count \u00b7 hit rate 67% (4/6) \u00b7 1 blocked`.' },
  { token: 'cooldown', label: 'README has no cooldown note', text: '- A blocked action waits for a cooldown before the agent can try it again.' },
  { token: 'confidence', label: 'README has no confidence note', text: '- `status` shows a confidence score for every action kind and context.' },
  { token: 'fix_line_endings', label: 'README has no line endings action note', text: '- `line_endings` checks every text file uses LF and `fix_line_endings` converts CRLF files back to LF.' },
  { token: 'changelog_entry', label: 'README has no changelog check note', text: '- `changelog_entry` checks the top CHANGELOG entry and `fix_changelog_entry` moves or adds it.' },
  { token: 'secrets', label: 'README has no secrets check note', text: '- `secrets` scans repo text for token-like strings and reports only the file and line.' },
  { token: 'ci_cache', label: 'README has no CI cache note', text: '- A fresh CI lookup is kept in `ci_cache` for 10 minutes, so the next cycle skips the `gh` call.' },
  { token: 'source_layout', label: 'README has no source layout check note', text: '- `source_layout` checks the README Source layout table lists every `src/` file and `fix_source_layout` repairs it.' },
  { token: 'ci_pins', label: 'README has no CI pins check note', text: '- `ci_pins` checks every workflow action is pinned to a full commit SHA.' },
  { token: 'UCB', label: 'README has no UCB exploration note', text: '- Decisions add a UCB exploration bonus from the time-decayed tries, so a close, uncertain action gets a fair chance.' },
  { token: 'time_rate', label: 'README has no time rate note', text: '- `status` adds a time-aware `time_rate` that fades old outcomes (3 day half-life).' },
  { token: 'cautionPenalty', label: 'README has no caution note', text: '- A one-strike action loses a small part of its score (`cautionPenalty`) so a healthy action can go first.' },
  { token: 'low_bound', label: 'README has no low bound note', text: '- `status` shows a Wilson 95% lower bound (`low_bound`) for every kind and context.' },
  { token: 'win_streak', label: 'README has no win streak note', text: '- `status` shows the `win_streak` (consecutive wins) for every kind and context.' },
  { token: 'script_syntax', label: 'README has no script syntax check note', text: '- `script_syntax` parses the built userscript without running it.' },
  { token: 'workflow_timeouts', label: 'README has no workflow timeouts check note', text: '- `workflow_timeouts` keeps `timeout-minutes` on every workflow job and `fix_workflow_timeouts` adds a safe 15 minute default.' },
  { token: 'workflow_permissions', label: 'README has no workflow permissions check note', text: '- `workflow_permissions` requires a top-level `permissions` block in every workflow and reports a missing one.' },
  { token: 'userscript_meta', label: 'README has no userscript meta check note', text: '- `userscript_meta` keeps the header update and download URLs on this repo\'s release files and `fix_meta_urls` repairs them.' },
  { token: 'workflow_safety', label: 'README has no workflow safety check note', text: '- `workflow_safety` reports a `pull_request_target` trigger or a `github.event` value used in a run line.' },
  { token: 'whitespace', label: 'README has no whitespace check note', text: '- `whitespace` keeps text files free of trailing spaces and makes sure each file ends with a newline; `fix_whitespace` cleans them.' },
  { token: 'hit_trend', label: 'README has no hit trend note', text: '- `status` adds the recent hit rate over the newest outcomes and the `hit_trend` (up, down or flat).' },
  { token: 'docs_links', label: 'README has no docs links check note', text: '- `docs_links` checks that relative links in README, CHANGELOG, SECURITY, PANEL and the research notes point to files that exist.' },
  { token: 'package_scripts', label: 'README has no package scripts check note', text: '- `package_scripts` checks the standard npm scripts and every `npm run` command in the docs and workflows; `fix_package_scripts` adds a missing standard script.' },
  { token: 'test_focus', label: 'README has no test focus check note', text: '- `test_focus` reports focused or skipped tests in `tests/`.' },
  { token: 'checks_ms', label: 'README has no checks_ms note', text: '- `last_observation` keeps `ms`, `tests_ms` and `checks_ms`, so status shows how long the checks and the tests took.' },
  { token: 'left_ms', label: 'README has no left_ms note', text: '- `status` shows `left_ms` for every blocked action, the time left before the next try.' },
  { token: 'tool_paths', label: 'README has no tool paths check note', text: '- `tool_paths` checks that every `node tools/<file>` command in the docs, workflows and npm scripts points to a file that exists.' },
  { token: 'release_workflow', label: 'README has no release workflow check note', text: '- `release_workflow` checks that `release.yml` keeps the tag check, the build, the tests, the checksum check and the three release assets.' },
  { token: 'fix_docs_links', label: 'README has no docs links fix note', text: '- `fix_docs_links` rewrites a moved doc link when exactly one file in the repo has that file name.' },
  { token: 'explore_scale', label: 'README has no explore_scale note', text: '- The UCB exploration bonus is scaled by the overall hit rate (`explore_scale`): more exploration after misses, more exploitation after wins.' },
  { token: 'last_ok', label: 'README has no last_ok note', text: '- `status` shows `last_ok` and `last_fail`, the newest ok and failed time for every kind and context.' },
  { token: 'last_fail', label: 'README has no last_fail note', text: '- `last_fail` is the newest failed time for a kind or context, or empty when it never failed.' },
  { token: 'fix_tool_paths', label: 'README has no tool paths fix note', text: '- `fix_tool_paths` rewrites a `node tools/<file>` command when the same tool exists with the other extension (.js or .mjs).' },
  { token: 'changelog_format', label: 'README has no changelog format check note', text: '- `changelog_format` checks that every CHANGELOG heading is well formed, a date when given is a real day, versions are unique and go newest first.' },
  { token: 'check_workflow', label: 'README has no check workflow note', text: '- `check_workflow` checks that `check.yml` keeps both triggers, the build, the tests, the build diff check, e2e and domains.' },
  { token: 'exploreScaleFor', label: 'README has no scope explore note', text: '- The exploration bonus follows the action scope hit rate (`exploreScaleFor`): an untried scope falls back to its kind, then to the overall hit rate.' },
  { token: 'docs_research', label: 'README has no research notes check note', text: '- `docs_research` checks that the newest CHANGELOG versions have a research note in `docs/research/`.' },
  { token: 'chosen_margin', label: 'README has no chosen_margin note', text: '- The cycle report adds `chosen_margin`, the UCB score gap between the chosen action and the runner-up.' },
  { token: 'chosen_explore_scale', label: 'README has no chosen_explore_scale note', text: '- The cycle report adds `chosen_explore_scale`, the exploration scale of the chosen action.' },
  { token: 'package_meta', label: 'README has no package meta check note', text: '- `package_meta` checks the package.json name, license, author, repository, engines and private fields.' },
  { token: 'fix_package_meta', label: 'README has no package meta fix note', text: '- `fix_package_meta` repairs the package.json metadata fields when they are stale.' },
  { token: 'research_notes', label: 'README has no research notes index note', text: '- `research_notes` checks that every research note names its version and every recent CHANGELOG version has its note.' },
  { token: 'last_fail_detail', label: 'README has no last fail detail note', text: '- `status` shows the last ok and last fail detail (`last_ok_detail`, `last_fail_detail`) for every kind and context.' },
  { token: 'workflow_concurrency', label: 'README has no workflow concurrency check note', text: '- `workflow_concurrency` checks that `check.yml` cancels stale runs on the same ref and `release.yml` never cancels a running release.' },
  { token: 'fix_workflow_concurrency', label: 'README has no workflow concurrency fix note', text: '- `fix_workflow_concurrency` adds or repairs the `check.yml` concurrency block.' },
  { token: 'momentumBonus', label: 'README has no momentum note', text: '- A scope on a win streak of 2 or more gets a small momentum bonus (`momentumBonus`, 1% per extra win, up to 2 steps) that fades with age.' },
  { token: 'chosen_momentum', label: 'README has no chosen_momentum note', text: '- The cycle report adds `chosen_momentum`, the momentum bonus of the chosen action.' },
  { token: 'blocks', label: 'README has no blocks note', text: '- Memory and status count `blocks` and `recoveries` per kind and context.' },
  { token: 'recoveries', label: 'README has no recoveries note', text: '- `recoveries` counts the wins that cleared a blocked action in that scope.' },
  { token: 'gitignore', label: 'README has no gitignore check note', text: '- `gitignore` checks that `.gitignore` keeps `node_modules/`, `.agent/memory.archive-*.json`, `.agent/check-report.md`, `*.log` and `*.tmp`, and `fix_gitignore` adds only the missing lines.' },
  { token: 'retryBonus', label: 'README has no retry bonus note', text: '- A scope whose block cooldown has ended gets a small retry bonus (`retryBonus`, 5%) so the agent tries it again; a fresh failure re-blocks it and a win clears it.' },
  { token: 'chosen_retry', label: 'README has no chosen_retry note', text: '- The cycle report adds `chosen_retry`, the retry bonus of the chosen action.' },
];

const PANEL_AGENT_NOTES = [
  { token: 'memory_health', label: 'PANEL has no memory_health check', text: '- `memory_health` flags expired blocks or a long history; `prune_memory` cleans them.' },
  { token: 'prune_memory', label: 'PANEL has no prune_memory action', text: '- `prune_memory` removes expired blocks and trims old history.' },
  { token: 'cooldown', label: 'PANEL has no cooldown note', text: '- A blocked action waits for a cooldown (6 hours, then longer after repeated failures) before it can be tried again.' },
  { token: 'confidence', label: 'PANEL has no confidence note', text: '- `status` shows a confidence score for every kind and context, and the recency rate reacts faster.' },
  { token: 'UCB', label: 'PANEL has no UCB exploration note', text: '- Decisions add a UCB exploration bonus from the time-decayed tries.' },
  { token: 'time_rate', label: 'PANEL has no time rate note', text: '- Status shows a time-aware `time_rate` per kind and context.' },
  { token: 'source_layout', label: 'PANEL has no source layout check note', text: '- The CLI checks `source_layout` and `ci_pins`, and `fix_source_layout` repairs the README table.' },
  { token: 'ci_pins', label: 'PANEL has no CI pins check note', text: '- `ci_pins` checks every workflow action is pinned to a full commit SHA.' },
  { token: 'low_bound', label: 'PANEL has no low bound note', text: '- Status shows a Wilson 95% lower bound (`low_bound`) and the `win_streak` per kind and context.' },
  { token: 'win_streak', label: 'PANEL has no win streak note', text: '- `win_streak` counts consecutive wins in status.' },
  { token: 'cautionPenalty', label: 'PANEL has no caution note', text: '- A one-strike action loses a small part of its score (`cautionPenalty`).' },
  { token: 'script_syntax', label: 'PANEL has no script syntax check note', text: '- The CLI checks `script_syntax` by parsing the built userscript without running it.' },
  { token: 'workflow_timeouts', label: 'PANEL has no workflow timeouts check note', text: '- The CLI checks `workflow_timeouts` (with `fix_workflow_timeouts`) and `workflow_permissions`.' },
  { token: 'workflow_permissions', label: 'PANEL has no workflow permissions check note', text: '- `workflow_permissions` requires a top-level permissions block.' },
  { token: 'userscript_meta', label: 'PANEL has no userscript meta check note', text: '- The CLI checks `userscript_meta` (with `fix_meta_urls`) and `workflow_safety`.' },
  { token: 'workflow_safety', label: 'PANEL has no workflow safety check note', text: '- `workflow_safety` reports an unsafe workflow trigger or run line.' },
  { token: 'whitespace', label: 'PANEL has no whitespace check note', text: '- `whitespace` keeps text files clean and `fix_whitespace` repairs them.' },
  { token: 'hit_trend', label: 'PANEL has no hit trend note', text: '- Status shows the recent hit rate and the `hit_trend`.' },
  { token: 'docs_links', label: 'PANEL has no docs links check note', text: '- The CLI checks `docs_links` so relative doc links resolve.' },
  { token: 'package_scripts', label: 'PANEL has no package scripts check note', text: '- `package_scripts` checks the standard npm scripts and `fix_package_scripts` adds a missing one.' },
  { token: 'test_focus', label: 'PANEL has no test focus check note', text: '- `test_focus` reports focused or skipped tests.' },
  { token: 'checks_ms', label: 'PANEL has no checks_ms note', text: '- Status splits the last observation time into `tests_ms` and `checks_ms`.' },
  { token: 'left_ms', label: 'PANEL has no left_ms note', text: '- Status shows `left_ms`, the time left on a blocked action.' },
  { token: 'tool_paths', label: 'PANEL has no tool paths check note', text: '- `tool_paths` checks that the `node tools/<file>` commands in the docs and workflows exist.' },
  { token: 'release_workflow', label: 'PANEL has no release workflow check note', text: '- `release_workflow` checks that `release.yml` keeps the tag check, build, tests, checksums and the three assets.' },
  { token: 'fix_docs_links', label: 'PANEL has no docs links fix note', text: '- `fix_docs_links` rewrites a moved doc link when the file name is unique in the repo.' },
  { token: 'explore_scale', label: 'PANEL has no explore_scale note', text: '- The UCB bonus is scaled by the overall hit rate (`explore_scale`).' },
  { token: 'last_ok', label: 'PANEL has no last_ok note', text: '- Status shows the `last_ok` and `last_fail` time per kind and context.' },
  { token: 'last_fail', label: 'PANEL has no last_fail note', text: '- `last_fail` is the newest failed time, or empty when the action never failed.' },
  { token: 'fix_tool_paths', label: 'PANEL has no tool paths fix note', text: '- `fix_tool_paths` rewrites a tool path when the same tool exists with the other extension.' },
  { token: 'changelog_format', label: 'PANEL has no changelog format check note', text: '- `changelog_format` checks the CHANGELOG headings, dates, duplicates and order.' },
  { token: 'check_workflow', label: 'PANEL has no check workflow note', text: '- `check_workflow` checks that `check.yml` keeps its triggers and test steps.' },
  { token: 'exploreScaleFor', label: 'PANEL has no scope explore note', text: '- The UCB bonus follows the action scope hit rate (`exploreScaleFor`) with a fallback to the overall hit rate.' },
  { token: 'docs_research', label: 'PANEL has no research notes check note', text: '- `docs_research` checks that the newest CHANGELOG versions have a research note.' },
  { token: 'chosen_margin', label: 'PANEL has no chosen_margin note', text: '- The cycle report adds `chosen_margin`, the UCB score gap to the runner-up.' },
  { token: 'chosen_explore_scale', label: 'PANEL has no chosen_explore_scale note', text: '- The cycle report adds `chosen_explore_scale`, the exploration scale of the chosen action.' },
  { token: 'package_meta', label: 'PANEL has no package meta check note', text: '- `package_meta` checks package.json metadata and `fix_package_meta` repairs it.' },
  { token: 'fix_package_meta', label: 'PANEL has no package meta fix note', text: '- `fix_package_meta` sets stale package.json name, license, author, repository, engines and private fields.' },
  { token: 'research_notes', label: 'PANEL has no research notes index note', text: '- `research_notes` checks that every research note names its version and recent versions have their note.' },
  { token: 'last_fail_detail', label: 'PANEL has no last fail detail note', text: '- `status` shows `last_ok_detail` and `last_fail_detail` for every kind and context.' },
  { token: 'workflow_concurrency', label: 'PANEL has no workflow concurrency check note', text: '- The CLI checks `workflow_concurrency` (with `fix_workflow_concurrency`): `check.yml` cancels stale runs and `release.yml` never cancels a release.' },
  { token: 'fix_workflow_concurrency', label: 'PANEL has no workflow concurrency fix note', text: '- `fix_workflow_concurrency` adds or repairs the `check.yml` concurrency block.' },
  { token: 'momentumBonus', label: 'PANEL has no momentum note', text: '- A scope on a win streak of 2 or more gets a small momentum bonus (`momentumBonus`) that fades with age.' },
  { token: 'chosen_momentum', label: 'PANEL has no chosen_momentum note', text: '- The cycle report adds `chosen_momentum`.' },
  { token: 'blocks', label: 'PANEL has no blocks note', text: '- Memory and status count `blocks` and `recoveries` per kind and context.' },
  { token: 'recoveries', label: 'PANEL has no recoveries note', text: '- `recoveries` counts the wins that cleared a blocked action.' },
  { token: 'gitignore', label: 'PANEL has no gitignore check note', text: '- The CLI checks `gitignore` (with `fix_gitignore`) so logs, temp files, check reports and memory archives stay out of git.' },
  { token: 'retryBonus', label: 'PANEL has no retry bonus note', text: '- A scope whose block cooldown has ended gets a small `retryBonus` for one retry.' },
  { token: 'chosen_retry', label: 'PANEL has no chosen_retry note', text: '- The cycle report adds `chosen_retry`.' },
];

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (_) {
    return '';
  }
}

function readLf(file) {
  return readText(file).split('\r\n').join('\n');
}

// One observe cycle reads the same files from several checks. This small
// reader keeps each file in memory so the cycle reads it only once.
function makeReader() {
  const textCache = new Map();
  const lfCache = new Map();
  return {
    text(file) {
      const key = path.resolve(file);
      if (!textCache.has(key)) textCache.set(key, readText(file));
      return textCache.get(key);
    },
    lf(file) {
      const key = path.resolve(file);
      if (!lfCache.has(key)) lfCache.set(key, this.text(file).split('\r\n').join('\n'));
      return lfCache.get(key);
    },
  };
}

function exists(file) {
  try {
    return fs.existsSync(file);
  } catch (_) {
    return false;
  }
}

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function parseVersion(text) {
  const m = /\/\/\s*@version\s+(\S+)/.exec(String(text || ''));
  return m ? m[1] : '';
}

function parseVersionConst(text) {
  const m = /const VERSION = "([^"]+)";/.exec(String(text || ''));
  return m ? m[1] : '';
}

function archiveStamp(date) {
  const d = date || new Date();
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
}

function uniqueArchivePath(dir, stamp, prefix) {
  const base = (prefix || 'memory.archive-') + stamp;
  let file = path.join(dir, base + '.json');
  let n = 1;
  while (exists(file)) {
    file = path.join(dir, base + '-' + n + '.json');
    n += 1;
  }
  return file;
}

function listTestFiles(rootDir) {
  const dir = path.join(rootDir, 'tests');
  if (!exists(dir)) return [];
  return fs.readdirSync(dir).filter((name) => name.endsWith('.test.js')).sort().map((name) => path.join('tests', name));
}

function repoTextFiles(rootDir) {
  const files = [];
  for (const name of ['README.md', 'CHANGELOG.md', 'SECURITY.md', 'package.json', 'slither-wraith.user.js', 'slither-wraith.meta.js', 'SHA256SUMS.txt', path.join('.agent', 'memory.json')]) {
    if (exists(path.join(rootDir, name))) files.push(name);
  }
  const addDir = (rel, test) => {
    const dir = path.join(rootDir, rel);
    if (!exists(dir)) return;
    for (const name of fs.readdirSync(dir).filter(test).sort()) files.push(path.join(rel, name));
  };
  addDir('src', (n) => n.endsWith('.js'));
  addDir('tools', (n) => /\.(js|mjs)$/.test(n));
  addDir('tests', (n) => n.endsWith('.test.js'));
  addDir(path.join('docs', 'research'), (n) => n.endsWith('.md'));
  if (exists(path.join(rootDir, 'docs', 'PANEL.md'))) files.push(path.join('docs', 'PANEL.md'));
  addDir(path.join('.github', 'workflows'), (n) => /\.ya?ml$/.test(n));
  return files;
}

function relName(rel) {
  return String(rel).split(path.sep).join('/');
}

function scanLineEndings(rootDir, reader, list) {
  const files = list || repoTextFiles(rootDir);
  const read = reader ? (file) => reader.text(file) : readText;
  const hits = [];
  for (const rel of files) {
    const text = read(path.join(rootDir, rel));
    if (text.includes('\r') && hits.length < 8) hits.push(relName(rel) + ': CRLF line endings');
  }
  return { files: files.length, hits };
}

const SECRET_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bsk-[A-Za-z0-9]{20,}/,
  /\bsk_live_[A-Za-z0-9]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

function scanSecrets(rootDir, reader, list) {
  const files = list || repoTextFiles(rootDir);
  const read = reader ? (file) => reader.lf(file) : readLf;
  const hits = [];
  const cliRel = path.join('tools', 'agent-cli.mjs');
  for (const rel of files) {
    const lines = read(path.join(rootDir, rel)).split('\n');
    let inPatterns = false;
    for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
      const line = lines[i];
      if (rel === cliRel) {
        if (line.includes('const SECRET_PATTERNS = [')) { inPatterns = true; continue; }
        if (inPatterns) { if (line.trim() === '];') inPatterns = false; continue; }
      }
      for (const re of SECRET_PATTERNS) {
        if (re.test(line)) {
          hits.push(relName(rel) + ':' + (i + 1) + ': secret-like token');
          break;
        }
      }
    }
  }
  return { files: files.length, hits };
}

function todayStamp(date) {
  const d = date || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function parseChangelogHead(text, version) {
  const lines = String(text || '').split('\n');
  const idx = lines.findIndex((l) => /^## /.test(l));
  if (idx < 0) return { ok: false, detail: 'CHANGELOG has no version heading', index: -1 };
  const heading = lines[idx];
  const m = /^## (\d+\.\d+\.\d+) - (\d{4}-\d{2}-\d{2})$/.exec(heading);
  if (m && m[1] === version) return { ok: true, detail: 'CHANGELOG starts with ' + heading.slice(3), index: idx };
  return { ok: false, detail: 'CHANGELOG top entry is "' + heading.slice(3) + '", expected ' + version + ' with a date', index: idx };
}

function sourceLayoutList(rootDir) {
  const out = [];
  const hasAgent = exists(path.join(rootDir, 'src', build.AGENT_FILE));
  let agentPlaced = false;
  for (const name of build.sourceFiles(rootDir)) {
    if (name === build.BOOT_FILE && hasAgent && !agentPlaced) {
      out.push(build.AGENT_FILE);
      agentPlaced = true;
    }
    out.push(name);
  }
  if (hasAgent && !agentPlaced) out.push(build.AGENT_FILE);
  return out;
}

function parseSourceLayout(readme) {
  const lines = String(readme || '').split('\n');
  const start = lines.findIndex((l) => /^##\s+Source layout\s*$/.test(l));
  if (start < 0) return { found: false, lines, start: -1, end: -1, rows: [], blockStart: -1, blockEnd: -1 };
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) { end = i; break; }
  }
  const rows = [];
  let tableStart = -1;
  let tableEnd = -1;
  for (let i = start + 1; i < end; i += 1) {
    const m = /^\|\s*`([^`]+\.js)`\s*\|\s*(.*?)\s*\|\s*$/.exec(lines[i]);
    if (m) {
      rows.push({ name: m[1], desc: m[2] });
      if (tableStart < 0) tableStart = i;
      tableEnd = i;
    }
  }
  let blockStart = tableStart;
  if (tableStart >= 0) {
    for (let i = tableStart - 1; i > start; i -= 1) {
      if (/^\|/.test(lines[i])) blockStart = i;
      else break;
    }
  }
  let blockEnd = tableEnd;
  if (tableEnd >= 0) {
    for (let i = tableEnd + 1; i < end; i += 1) {
      if (/^\|/.test(lines[i])) blockEnd = i;
      else break;
    }
  }
  return { found: true, lines, start, end, rows, blockStart, blockEnd };
}

function sourceDescription(rootDir, name, existing) {
  const keep = String(existing || '').trim();
  if (keep) return keep;
  if (name === build.AGENT_FILE) return 'repo agent pure core and browser adapter (joined before boot)';
  if (name === '000-header.js') return 'userscript metadata header, IIFE open and double-boot guard';
  const text = readText(path.join(rootDir, 'src', name));
  const m = /\/\*\s*-+\s*([a-zA-Z0-9 _/-]+?)\s*-+\s*\*\//.exec(text.slice(0, 600));
  if (m) return m[1].trim() + ' section';
  return 'source part';
}

function scanSourceLayout(rootDir, readme) {
  const actual = sourceLayoutList(rootDir);
  const parsed = parseSourceLayout(readme);
  const listed = parsed.rows.map((r) => r.name);
  const missing = actual.filter((n) => !listed.includes(n));
  const stale = listed.filter((n) => !actual.includes(n));
  const ok = parsed.found && missing.length === 0 && stale.length === 0;
  let detail;
  if (!parsed.found) detail = 'README has no Source layout section';
  else if (ok) detail = 'README source layout lists all ' + actual.length + ' src files';
  else {
    const notes = [];
    if (missing.length) notes.push('missing ' + missing.join(', '));
    if (stale.length) notes.push('stale ' + stale.join(', '));
    detail = notes.join('; ');
  }
  return { ok, detail, missing, stale, actual };
}

function applySourceLayout(rootDir, text) {
  const actual = sourceLayoutList(rootDir);
  const parsed = parseSourceLayout(text);
  const existing = {};
  for (const r of parsed.rows) existing[r.name] = r.desc;
  const tableLines = ['| file | what it holds |', '|---|---|'];
  for (const name of actual) tableLines.push('| `' + name + '` | ' + sourceDescription(rootDir, name, existing[name]) + ' |');
  if (!parsed.found) {
    const section = [
      '## Source layout',
      '',
      'The files in `src/` are parts of one IIFE. They share one scope and are not',
      'loaded one by one. The build joins the numbered files in name order and puts',
      '`agent.js` right before `280-boot.js`.',
      '',
      ...tableLines,
      '',
    ];
    return {
      text: String(text || '').replace(/\s*$/, '\n\n') + section.join('\n'),
      changed: true,
      detail: 'README source layout added with ' + actual.length + ' src files',
    };
  }
  const lines = parsed.lines.slice();
  if (parsed.blockStart >= 0) lines.splice(parsed.blockStart, parsed.blockEnd - parsed.blockStart + 1, ...tableLines);
  else lines.splice(parsed.start + 1, 0, '', ...tableLines);
  const out = lines.join('\n');
  if (out === text) return { text: out, changed: false, detail: 'README source layout is already current' };
  const missing = actual.filter((n) => !parsed.rows.some((r) => r.name === n));
  const stale = parsed.rows.filter((r) => !actual.includes(r.name)).map((r) => r.name);
  const notes = [];
  if (missing.length) notes.push('added ' + missing.join(', '));
  if (stale.length) notes.push('removed ' + stale.join(', '));
  if (!notes.length) notes.push('reordered the table');
  return { text: out, changed: true, detail: 'README source layout updated: ' + notes.join('; ') };
}

function scanCiPins(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const dir = path.join(rootDir, '.github', 'workflows');
  const files = exists(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
  const hits = [];
  let total = 0;
  for (const name of files) {
    const lines = read(path.join(dir, name)).split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const m = /^\s*(?:-\s*)?uses:\s*['"]?([^\s'"#]+)/.exec(lines[i]);
      if (!m) continue;
      const ref = m[1];
      if (ref.startsWith('./') || ref.startsWith('docker://')) continue;
      const at = ref.lastIndexOf('@');
      const action = at > 0 ? ref.slice(0, at) : ref;
      const pin = at > 0 ? ref.slice(at + 1) : '';
      total += 1;
      if (!/^[0-9a-f]{40}$/.test(pin)) hits.push(relName(name) + ':' + (i + 1) + ': ' + action + '@' + (pin || 'no ref'));
    }
  }
  return { files: files.length, total, hits };
}

const JOB_LINE = /^ {2}([A-Za-z0-9_-]+):\s*(#.*)?$/;
const JOB_END = /^\S/;
const TIMEOUT_LINE = /^ {4,}timeout-minutes:\s*(\d+)\s*(#.*)?$/;

function workflowFiles(rootDir) {
  const dir = path.join(rootDir, '.github', 'workflows');
  return exists(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
}

function scanWorkflowTimeouts(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const dir = path.join(rootDir, '.github', 'workflows');
  const files = workflowFiles(rootDir);
  const bad = [];
  let jobs = 0;
  for (const name of files) {
    const lines = read(path.join(dir, name)).split('\n');
    let inJobs = false;
    let job = '';
    let hasTimeout = false;
    const endJob = () => {
      if (!job) return;
      jobs += 1;
      if (!hasTimeout) bad.push(name + ': job ' + job + ' has no timeout-minutes');
    };
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (/^jobs:\s*(#.*)?$/.test(line)) { endJob(); job = ''; inJobs = true; continue; }
      if (!inJobs) continue;
      if (JOB_END.test(line)) { endJob(); job = ''; inJobs = false; continue; }
      const jm = JOB_LINE.exec(line);
      if (jm) { endJob(); job = jm[1]; hasTimeout = false; continue; }
      if (!job) continue;
      const tm = TIMEOUT_LINE.exec(line);
      if (tm) {
        hasTimeout = true;
        const v = Number(tm[1]);
        if (v < 1 || v > 120) bad.push(name + ': job ' + job + ' timeout-minutes is ' + v);
      }
    }
    endJob();
  }
  return {
    ok: files.length > 0 && bad.length === 0,
    files: files.length,
    jobs: jobs,
    bad: bad,
    detail: !files.length ? 'no workflow files found' : bad.length ? bad.join('; ') : files.length + ' workflows, ' + jobs + ' jobs set timeout-minutes',
  };
}

function scanWorkflowPermissions(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const dir = path.join(rootDir, '.github', 'workflows');
  const files = workflowFiles(rootDir);
  const bad = [];
  for (const name of files) {
    const lines = read(path.join(dir, name)).split('\n');
    if (!lines.some((l) => /^permissions:\s*(\S.*)?$/.test(l))) bad.push(name + ' has no top-level permissions');
  }
  return {
    ok: files.length > 0 && bad.length === 0,
    files: files.length,
    bad: bad,
    detail: !files.length ? 'no workflow files found' : bad.length ? bad.join('; ') : 'all ' + files.length + ' workflows set top-level permissions',
  };
}

// Add a safe 15 minute timeout to every job that has none, and clamp an
// out-of-range value. It never touches permissions or any other key.
function fixWorkflowTimeoutsText(before) {
  const lines = before.split('\n');
  const out = [];
  const notes = [];
  let inJobs = false;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    out.push(line);
    if (/^jobs:\s*(#.*)?$/.test(line)) { inJobs = true; i += 1; continue; }
    if (!inJobs) { i += 1; continue; }
    if (JOB_END.test(line)) { inJobs = false; i += 1; continue; }
    const jm = JOB_LINE.exec(line);
    if (!jm) { i += 1; continue; }
    const body = [];
    let j = i + 1;
    while (j < lines.length && !JOB_LINE.test(lines[j]) && !JOB_END.test(lines[j])) {
      body.push(lines[j]);
      j += 1;
    }
    let found = false;
    for (let k = 0; k < body.length; k += 1) {
      const tm = TIMEOUT_LINE.exec(body[k]);
      if (!tm) continue;
      found = true;
      const v = Number(tm[1]);
      if (v < 1 || v > 120) {
        body[k] = body[k].replace(/timeout-minutes:\s*\d+/, 'timeout-minutes: 15');
        notes.push(jm[1] + ' timeout clamped');
      }
      break;
    }
    if (!found) {
      body.unshift('    timeout-minutes: 15');
      notes.push(jm[1] + ' timeout');
    }
    out.push(...body);
    i = j;
  }
  return { text: out.join('\n'), notes: notes };
}

function applyWorkflowTimeouts(rootDir) {
  const dir = path.join(rootDir, '.github', 'workflows');
  const files = workflowFiles(rootDir);
  if (!files.length) return { ok: false, changed: false, detail: 'workflow folder is missing' };
  let changed = false;
  const notes = [];
  for (const name of files) {
    const file = path.join(dir, name);
    const before = readLf(file);
    const res = fixWorkflowTimeoutsText(before);
    if (res.text === before) continue;
    fs.writeFileSync(file, res.text);
    changed = true;
    for (const note of res.notes) notes.push(name + ' ' + note);
  }
  if (!changed) return { ok: true, changed: false, detail: 'workflow timeouts are already current' };
  return { ok: true, changed: true, detail: 'workflow timeouts fixed: ' + notes.join(', ') };
}

// Compile the built userscript without running it. vm.Script only parses.
function checkScriptSyntax(rootDir, reader) {
  const file = path.join(rootDir, 'slither-wraith.user.js');
  const text = reader ? reader.text(file) : readText(file);
  if (!text) return { ok: false, detail: 'slither-wraith.user.js is missing' };
  try {
    new vm.Script(text, { filename: 'slither-wraith.user.js' });
    return { ok: true, detail: 'slither-wraith.user.js parses' };
  } catch (err) {
    const msg = String(err && err.message ? err.message : err).split('\n')[0].slice(0, 160);
    return { ok: false, detail: 'slither-wraith.user.js does not parse: ' + msg };
  }
}

function parseMetaHeader(text) {
  const keys = {};
  const matches = [];
  for (const line of String(text || '').split('\n')) {
    const m = /^\/\/\s*@([A-Za-z-]+)(?:\s+(.*))?$/.exec(line.trim());
    if (!m) continue;
    const key = m[1];
    const value = (m[2] || '').trim();
    if (key === 'match') matches.push(value);
    else if (!(key in keys)) keys[key] = value;
  }
  return { keys, matches };
}

// The userscript header is the auto-update contract: the update and download
// URLs must point at this repo's release files, and the match lines must
// cover both game domains. A wrong URL breaks auto-update with no error.
function scanUserscriptMeta(rootDir, reader) {
  const file = path.join(rootDir, 'src', '000-header.js');
  const text = reader ? reader.lf(file) : readLf(file);
  if (!text) {
    return { ok: false, detail: 'src/000-header.js is missing', url_bad: ['src/000-header.js is missing'], key_bad: [] };
  }
  const header = parseMetaHeader(text);
  const urlBad = [];
  if (header.keys.updateURL !== META_UPDATE_URL) urlBad.push('@updateURL is ' + (header.keys.updateURL || 'missing'));
  if (header.keys.downloadURL !== META_DOWNLOAD_URL) urlBad.push('@downloadURL is ' + (header.keys.downloadURL || 'missing'));
  const keyBad = [];
  for (const key of ['name', 'namespace', 'version', 'description', 'author', 'license']) {
    if (!header.keys[key]) keyBad.push('@' + key + ' is missing');
  }
  if (header.keys['run-at'] !== 'document-idle') keyBad.push('@run-at is not document-idle');
  if (header.keys.grant !== 'none') keyBad.push('@grant is not none');
  if (!/^\/\/\s*@noframes\b/m.test(text)) keyBad.push('@noframes is missing');
  for (const match of META_MATCHES) {
    if (!header.matches.includes(match)) keyBad.push('@match ' + match + ' is missing');
  }
  const ok = urlBad.length === 0 && keyBad.length === 0;
  return {
    ok,
    detail: ok ? 'header has the update URLs and required keys' : urlBad.concat(keyBad).join('; '),
    url_bad: urlBad,
    key_bad: keyBad,
  };
}

function fixMetaUrlsText(before) {
  const lines = String(before || '').split('\n');
  const openAt = lines.findIndex((l) => /^\/\/\s*==UserScript==/.test(l));
  const closeAt = lines.findIndex((l) => /^\/\/\s*==\/UserScript==/.test(l));
  if (openAt < 0 || closeAt < 0 || closeAt < openAt) return { ok: false, text: before, notes: [] };
  const out = lines.slice();
  const notes = [];
  const setUrl = (key, value, label) => {
    const close = out.findIndex((l) => /^\/\/\s*==\/UserScript==/.test(l));
    const re = new RegExp('^(\\/\\/\\s*@' + key + '\\s+).*$');
    let at = -1;
    for (let i = openAt + 1; i < close; i += 1) {
      if (re.test(out[i])) { at = i; break; }
    }
    if (at >= 0) {
      const next = out[at].replace(re, '$1' + value);
      if (next !== out[at]) { out[at] = next; notes.push(label); }
      return;
    }
    let insertAt = close;
    for (let i = openAt + 1; i < close; i += 1) {
      if (/^\/\/\s*@match\b/.test(out[i])) { insertAt = i; break; }
    }
    const pad = key === 'updateURL' ? '    ' : '  ';
    out.splice(insertAt, 0, '// @' + key + pad + value);
    notes.push(label);
  };
  setUrl('updateURL', META_UPDATE_URL, 'update URL');
  setUrl('downloadURL', META_DOWNLOAD_URL, 'download URL');
  return { ok: true, text: out.join('\n'), notes };
}

// GitHub Actions security basics: never trigger on pull_request_target (the
// base repo token and secrets are in reach) and never put attacker-controlled
// github.event or github.head_ref values straight inside a run shell line.
function scanWorkflowSafety(rootDir, reader) {
  const dir = path.join(rootDir, '.github', 'workflows');
  const files = workflowFiles(rootDir);
  if (!files.length) return { ok: false, detail: 'workflow folder is missing', hits: ['workflow folder is missing'] };
  const hits = [];
  const unsafeExpr = /\$\{\{[^}]*\b(?:github\.event|github\.head_ref)\b[^}]*\}\}/;
  for (const name of files) {
    const text = reader ? reader.lf(path.join(dir, name)) : readLf(path.join(dir, name));
    const lines = text.split('\n');
    let inOn = false;
    let onIndent = -1;
    let runIndent = -1;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = line.length - line.replace(/^\s*/, '').length;
      if (runIndent >= 0) {
        if (indent > runIndent) {
          if (unsafeExpr.test(line) && hits.length < 8) hits.push(name + ':' + (i + 1) + ': unsafe expression in run');
          continue;
        }
        runIndent = -1;
      }
      if (/^on:\s*/.test(trimmed) && indent === 0) {
        const rest = trimmed.slice(3).trim();
        if (rest.includes('pull_request_target') && hits.length < 8) hits.push(name + ':' + (i + 1) + ': pull_request_target trigger');
        if (!rest) { inOn = true; onIndent = indent; }
        continue;
      }
      if (inOn) {
        if (indent <= onIndent) inOn = false;
        else if (/^pull_request_target\s*:/.test(trimmed) && hits.length < 8) hits.push(name + ':' + (i + 1) + ': pull_request_target trigger');
      }
      const runMatch = /^(?:-\s+)?run:\s*(.*)$/.exec(trimmed);
      if (runMatch) {
        const rest = runMatch[1].trim();
        if (/^[|>][-+0-9]*$/.test(rest)) runIndent = indent;
        else if (rest && unsafeExpr.test(rest) && hits.length < 8) hits.push(name + ':' + (i + 1) + ': unsafe expression in run');
      }
    }
  }
  const ok = hits.length === 0;
  return { ok, detail: ok ? 'workflows have safe triggers and run lines' : hits.join('; '), hits };
}

// Top-level block of one YAML key: the key line plus every indented line
// under it. Trailing blank lines are left outside the block.
function findTopLevelBlock(lines, key) {
  const re = new RegExp('^' + key + ':\\s*(.*)$');
  for (let i = 0; i < lines.length; i += 1) {
    const m = re.exec(lines[i]);
    if (!m) continue;
    let end = i + 1;
    while (end < lines.length && (/^[ \t]+\S/.test(lines[end]) || lines[end].trim() === '')) end += 1;
    while (end > i + 1 && lines[end - 1].trim() === '') end -= 1;
    return { start: i, end: end, inline: m[1].trim(), lines: lines.slice(i, end) };
  }
  return null;
}

// The CI workflow cancels stale runs on the same ref so a new push does not
// race an old one; the release workflow must never cancel a running release.
function scanWorkflowConcurrency(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const dir = path.join(rootDir, '.github', 'workflows');
  const checkFile = path.join(dir, 'check.yml');
  const issues = [];
  let checkFixable = false;
  if (!exists(checkFile)) {
    issues.push('check.yml is missing');
  } else {
    const lines = read(checkFile).split('\n');
    const block = findTopLevelBlock(lines, 'concurrency');
    if (!block) {
      issues.push('check.yml has no top-level concurrency block');
      checkFixable = true;
    } else {
      const body = block.lines.join('\n');
      const before = issues.length;
      if (block.inline) issues.push('check.yml concurrency is not a block');
      if (!/^\s+group:\s*\S+/m.test(body)) issues.push('check.yml concurrency has no group');
      else if (!body.includes('github.ref')) issues.push('check.yml concurrency group does not use github.ref');
      if (!/^\s+cancel-in-progress:\s*true\s*(#.*)?$/m.test(body)) issues.push('check.yml concurrency does not cancel in progress');
      if (issues.length > before) checkFixable = true;
    }
  }
  let releaseIssue = false;
  const releaseFile = path.join(dir, 'release.yml');
  if (exists(releaseFile)) {
    const block = findTopLevelBlock(read(releaseFile).split('\n'), 'concurrency');
    if (block && /^\s+cancel-in-progress:\s*true\s*(#.*)?$/m.test(block.lines.join('\n'))) {
      issues.push('release.yml cancels a running release');
      releaseIssue = true;
    }
  }
  const ok = issues.length === 0;
  return {
    ok,
    fixable: checkFixable && !releaseIssue,
    issues,
    detail: ok ? 'check.yml cancels stale runs and release.yml never cancels a release' : issues.join('; '),
  };
}

function fixWorkflowConcurrencyText(before) {
  const lines = String(before || '').split('\n');
  const block = findTopLevelBlock(lines, 'concurrency');
  if (block) {
    if (block.lines.join('\n') === WORKFLOW_CONCURRENCY_BLOCK.join('\n')) return { text: before, changed: false };
    const out = lines.slice(0, block.start).concat(WORKFLOW_CONCURRENCY_BLOCK, lines.slice(block.end));
    return { text: out.join('\n'), changed: true };
  }
  const jobsAt = lines.findIndex((l) => /^jobs:\s*(#.*)?$/.test(l));
  const insertAt = jobsAt >= 0 ? jobsAt : lines.length;
  const head = lines.slice(0, insertAt);
  while (head.length && head[head.length - 1].trim() === '') head.pop();
  const tail = lines.slice(insertAt);
  const out = tail.length
    ? head.concat(['', ...WORKFLOW_CONCURRENCY_BLOCK, ''], tail)
    : head.concat(['', ...WORKFLOW_CONCURRENCY_BLOCK]);
  return { text: out.join('\n'), changed: true };
}

// Keep dependencies, memory archives, check reports, logs and temp files out of git.
function gitignoreNorm(line) {
  return String(line || '').trim().replace(/\/+$/, '');
}

function gitignoreLines(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

function scanGitignore(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const file = path.join(rootDir, '.gitignore');
  if (!exists(file)) {
    return { ok: false, fixable: true, missing: GITIGNORE_REQUIRED.slice(), detail: '.gitignore is missing' };
  }
  let stat = null;
  try { stat = fs.statSync(file); } catch (_) { stat = null; }
  if (!stat || !stat.isFile()) {
    return { ok: false, fixable: false, missing: [], detail: '.gitignore is not a file' };
  }
  const have = new Set(gitignoreLines(read(file)).map(gitignoreNorm));
  const missing = GITIGNORE_REQUIRED.filter((p) => !have.has(gitignoreNorm(p)));
  if (missing.length) {
    return { ok: false, fixable: true, missing: missing, detail: 'missing .gitignore patterns: ' + missing.join(', ') };
  }
  return { ok: true, fixable: false, missing: [], detail: '.gitignore ignores node_modules, memory archives, check reports, logs and temp files' };
}

function fixGitignoreText(before, missing) {
  const text = String(before || '');
  const have = new Set(gitignoreLines(text).map(gitignoreNorm));
  const add = (Array.isArray(missing) ? missing : []).filter((p) => !have.has(gitignoreNorm(p)));
  if (!add.length) return { text: text, changed: false };
  if (!text) {
    return { text: '# Keep dependencies, local memory archives, check reports, logs and temp files out of git.\n' + add.join('\n') + '\n', changed: true };
  }
  const base = text.endsWith('\n') ? text : text + '\n';
  return { text: base + add.join('\n') + '\n', changed: true };
}

// Relative links in the docs must point to files that exist in the repo.
// Every file in the repo except git, dependencies and agent state. Used to
// find the real path of a moved doc file when a relative link breaks.
function repoFiles(rootDir) {
  const out = [];
  const skip = new Set(['.git', 'node_modules', '.agent']);
  const walk = (rel) => {
    const dir = rel ? path.join(rootDir, rel) : rootDir;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
    for (const ent of entries) {
      if (skip.has(ent.name)) continue;
      const child = rel ? path.join(rel, ent.name) : ent.name;
      if (ent.isDirectory()) walk(child);
      else if (ent.isFile()) out.push(relName(child));
    }
  };
  walk('');
  return out;
}

function scanDocLinks(rootDir, reader) {
  const files = [];
  for (const name of DOC_LINK_FILES) {
    if (exists(path.join(rootDir, name))) files.push(name);
  }
  const researchDir = path.join(rootDir, 'docs', 'research');
  if (exists(researchDir)) {
    for (const name of fs.readdirSync(researchDir).filter((n) => n.endsWith('.md')).sort()) {
      files.push(path.join('docs', 'research', name));
    }
  }
  const hits = [];
  const broken = [];
  let links = 0;
  const linkRe = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  for (const rel of files) {
    const text = reader ? reader.lf(path.join(rootDir, rel)) : readLf(path.join(rootDir, rel));
    const lines = text.split('\n');
    for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
      linkRe.lastIndex = 0;
      let m;
      while ((m = linkRe.exec(lines[i]))) {
        const raw = m[1].trim();
        if (!raw || /^(https?:|mailto:|#|data:)/i.test(raw)) continue;
        const href = raw.split('#')[0];
        if (!href) continue;
        links += 1;
        let target = href;
        try { target = decodeURIComponent(href); } catch (_) { target = href; }
        if (!exists(path.resolve(rootDir, path.dirname(rel), target))) {
          hits.push(relName(rel) + ':' + (i + 1) + ': ' + raw + ' is missing');
          broken.push({ file: relName(rel), line: i + 1, raw: raw, target: target, next: '' });
        }
        if (hits.length >= 8) break;
      }
    }
    if (hits.length >= 8) break;
  }
  if (broken.length) {
    const all = repoFiles(rootDir);
    for (const b of broken) {
      const anchorAt = b.raw.indexOf('#');
      const pathPart = anchorAt >= 0 ? b.raw.slice(0, anchorAt) : b.raw;
      const anchor = anchorAt >= 0 ? b.raw.slice(anchorAt) : '';
      let decoded = pathPart;
      try { decoded = decodeURIComponent(pathPart); } catch (_) { decoded = pathPart; }
      const base = path.posix.basename(decoded);
      const matches = all.filter((f) => path.posix.basename(f) === base);
      if (matches.length === 1) {
        b.next = path.posix.relative(path.posix.dirname(b.file), matches[0]) + anchor;
      }
    }
  }
  const ok = hits.length === 0;
  return {
    ok,
    files: files.length,
    links,
    hits: hits.slice(0, 8),
    broken,
    detail: ok ? links + ' relative links in ' + files.length + ' docs resolve' : hits.join('; '),
  };
}

// package.json scripts must cover the standard commands and every npm run
// command named in the README and the workflows.
function scanPackageScripts(rootDir, reader, pkg) {
  const scripts = pkg && pkg.scripts && typeof pkg.scripts === 'object' && !Array.isArray(pkg.scripts) ? pkg.scripts : {};
  const has = (name) => typeof scripts[name] === 'string' && scripts[name].trim().length > 0;
  const missingRequired = Object.keys(STANDARD_SCRIPTS).filter((name) => !has(name));
  const missingRefs = [];
  const scanText = (label, text) => {
    const re = /\bnpm run ([a-z0-9:_-]+)/g;
    let m;
    while ((m = re.exec(text))) {
      if (has(m[1])) continue;
      const hit = label + ': npm run ' + m[1];
      if (!missingRefs.includes(hit)) missingRefs.push(hit);
    }
  };
  const read = reader ? (file) => reader.lf(file) : readLf;
  scanText('README.md', read(path.join(rootDir, 'README.md')));
  for (const name of workflowFiles(rootDir)) scanText('.github/workflows/' + name, read(path.join(rootDir, '.github', 'workflows', name)));
  const ok = missingRequired.length === 0 && missingRefs.length === 0;
  const parts = [];
  for (const name of missingRequired) parts.push('package.json has no ' + name + ' script');
  for (const ref of missingRefs) parts.push(ref + ' is missing');
  return {
    ok,
    detail: ok ? 'package scripts cover the standard commands and the docs' : parts.slice(0, 8).join('; '),
    missing_required: missingRequired,
    missing_refs: missingRefs.slice(0, 8),
  };
}

// A focused or skipped test in tests/ would quietly drop coverage.
function scanTestFocus(rootDir, reader) {
  const files = listTestFiles(rootDir);
  const hits = [];
  const focusRe = /\b(?:test|it|describe)\.(?:only|skip|to(?:do))\s*\(|\{\s*(?:only|skip)\s*:\s*true\s*\}/;
  for (const rel of files) {
    const text = reader ? reader.lf(path.join(rootDir, rel)) : readLf(path.join(rootDir, rel));
    const lines = text.split('\n');
    for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
      if (focusRe.test(lines[i])) hits.push(relName(rel) + ':' + (i + 1) + ': focused or skipped test');
    }
    if (hits.length >= 8) break;
  }
  const ok = hits.length === 0;
  return {
    ok,
    files: files.length,
    hits: hits.slice(0, 8),
    detail: ok ? 'no focused or skipped tests in ' + files.length + ' test files' : hits.join('; '),
  };
}

// Every node tools/<file> command named in the README, the workflows and the
// npm scripts must point to a tool file that exists. A broken path that matches
// the same tool with the other extension (.js or .mjs) gets a `next` path so
// fix_tool_paths can rewrite it.
function scanToolPaths(rootDir, reader, pkg) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const refs = [];
  const missing = [];
  const broken = [];
  const note = (file, line, label, rel) => {
    const hit = label + ': ' + rel + ' is missing';
    if (!missing.includes(hit)) missing.push(hit);
    if (!broken.some((b) => b.file === file && b.line === line && b.raw === rel)) {
      broken.push({ file: file, line: line, raw: rel, target: rel, next: '' });
    }
  };
  const scanText = (file, label, text) => {
    const re = /\bnode\s+(tools\/[A-Za-z0-9._\/-]+\.m?js)\b/g;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(lines[i]))) {
        const rel = m[1];
        if (!refs.includes(rel)) refs.push(rel);
        if (!exists(path.join(rootDir, rel))) note(file, i + 1, label, rel);
      }
    }
  };
  scanText('README.md', 'README.md', read(path.join(rootDir, 'README.md')));
  for (const name of workflowFiles(rootDir)) {
    const rel = '.github/workflows/' + name;
    scanText(rel, rel, read(path.join(rootDir, rel)));
  }
  const scripts = pkg && pkg.scripts && typeof pkg.scripts === 'object' && !Array.isArray(pkg.scripts) ? pkg.scripts : {};
  const pkgText = read(path.join(rootDir, 'package.json'));
  const pkgLines = pkgText.split('\n');
  for (const name of Object.keys(scripts).sort()) {
    if (typeof scripts[name] !== 'string') continue;
    const re = /\bnode\s+(tools\/[A-Za-z0-9._\/-]+\.m?js)\b/g;
    let m;
    while ((m = re.exec(scripts[name]))) {
      const rel = m[1];
      if (!refs.includes(rel)) refs.push(rel);
      if (!exists(path.join(rootDir, rel))) {
        let line = 1;
        for (let i = 0; i < pkgLines.length; i += 1) {
          if (pkgLines[i].includes(rel)) { line = i + 1; break; }
        }
        note('package.json', line, 'package.json script ' + name, rel);
      }
    }
  }
  for (const b of broken) {
    let alt = '';
    if (/\.js$/.test(b.raw)) alt = b.raw.slice(0, -3) + '.mjs';
    else if (/\.mjs$/.test(b.raw)) alt = b.raw.slice(0, -4) + '.js';
    if (alt && exists(path.join(rootDir, alt))) b.next = alt;
  }
  const ok = missing.length === 0;
  return {
    ok,
    refs: refs.length,
    hits: missing.slice(0, 8),
    broken: broken.slice(0, 20),
    detail: ok ? refs.length + ' tool paths in the docs and workflows exist' : missing.slice(0, 8).join('; '),
  };
}

// The changelog is the release record: every heading must be a clean version
// line, a date when given must be a real day, versions must be unique and go
// from newest to oldest.
function scanChangelogFormat(rootDir, reader) {
  const file = path.join(rootDir, 'CHANGELOG.md');
  if (!exists(file)) return { ok: false, entries: 0, hits: ['CHANGELOG.md is missing'], detail: 'CHANGELOG.md is missing' };
  const text = reader ? reader.lf(file) : readLf(file);
  const lines = text.split('\n');
  const hits = [];
  const seen = {};
  let entries = 0;
  let prev = null;
  const headingRe = /^## (\d+)\.(\d+)\.(\d+)(?: - (\d{4}-\d{2}-\d{2}))?\s*$/;
  for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
    if (!/^## /.test(lines[i])) continue;
    entries += 1;
    const m = headingRe.exec(lines[i]);
    if (!m) { hits.push('CHANGELOG.md:' + (i + 1) + ': bad heading'); continue; }
    const version = m[1] + '.' + m[2] + '.' + m[3];
    if (seen[version]) hits.push('CHANGELOG.md:' + (i + 1) + ': duplicate version ' + version);
    seen[version] = true;
    if (m[4]) {
      const d = new Date(m[4] + 'T00:00:00Z');
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[4]) hits.push('CHANGELOG.md:' + (i + 1) + ': bad date ' + m[4]);
    }
    const cur = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (prev && (prev[0] - cur[0] || prev[1] - cur[1] || prev[2] - cur[2]) <= 0) {
      hits.push('CHANGELOG.md:' + (i + 1) + ': version ' + version + ' is not older than the entry above');
    }
    prev = cur;
  }
  if (!entries) hits.push('CHANGELOG.md has no version entries');
  const ok = hits.length === 0;
  return {
    ok,
    entries: entries,
    hits: hits.slice(0, 8),
    detail: ok ? entries + ' CHANGELOG entries are well formed and newest first' : hits.slice(0, 8).join('; '),
  };
}

// The CI workflow must keep both triggers and the steps that guard every push:
// build, checks, the build diff check and the browser suites.
function scanCheckWorkflow(rootDir, reader) {
  const file = path.join(rootDir, '.github', 'workflows', 'check.yml');
  if (!exists(file)) return { ok: false, hits: ['check.yml is missing'], detail: 'check workflow is missing' };
  const text = reader ? reader.lf(file) : readLf(file);
  const need = [
    ['push:', 'push trigger'],
    ['pull_request:', 'pull request trigger'],
    ['npm run build', 'build step'],
    ['npm run check', 'check step'],
    ['git diff --exit-code', 'build no diff check'],
    ['npm run test:e2e', 'browser e2e step'],
    ['npm run test:domains', 'domains step'],
  ];
  const missing = [];
  for (const [needle, label] of need) {
    if (!text.includes(needle)) missing.push('check.yml has no ' + label);
  }
  const ok = missing.length === 0;
  return {
    ok,
    hits: missing.slice(0, 8),
    detail: ok ? 'check workflow keeps both triggers, the build, the tests, the build diff check, e2e and domains' : missing.slice(0, 8).join('; '),
  };
}

// The newest CHANGELOG versions are the recent rounds: each one needs its
// research note in docs/research/round-<version>.md.
function scanDocsResearch(rootDir, reader) {
  const file = path.join(rootDir, 'CHANGELOG.md');
  if (!exists(file)) return { ok: false, versions: [], hits: ['CHANGELOG.md is missing'], detail: 'CHANGELOG.md is missing' };
  const text = reader ? reader.lf(file) : readLf(file);
  const versions = [];
  const headingRe = /^## (\d+\.\d+\.\d+)(?:\s|$)/;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length && versions.length < 3; i += 1) {
    if (!/^## /.test(lines[i])) continue;
    const m = headingRe.exec(lines[i]);
    if (m && !versions.includes(m[1])) versions.push(m[1]);
  }
  const missing = [];
  for (const v of versions) {
    const rel = 'docs/research/round-' + v + '.md';
    if (!exists(path.join(rootDir, 'docs', 'research', 'round-' + v + '.md'))) missing.push(rel + ' is missing');
  }
  if (!versions.length) missing.push('CHANGELOG.md has no version entries');
  const ok = missing.length === 0;
  return {
    ok,
    versions: versions,
    hits: missing.slice(0, 8),
    detail: ok ? 'the newest ' + versions.length + ' versions have research notes' : missing.slice(0, 8).join('; '),
  };
}

// package.json metadata should match this repo: name, license, author,
// repository, engines and private. The fix action only rewrites these fields.
function scanPackageMeta(rootDir, reader) {
  const file = path.join(rootDir, 'package.json');
  if (!exists(file)) return { ok: false, detail: 'package.json is missing', issues: [], fixable: false };
  let pkg;
  try {
    pkg = JSON.parse(reader ? reader.text(file) : readText(file));
  } catch (_) {
    return { ok: false, detail: 'package.json is not valid JSON', issues: [], fixable: false };
  }
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    return { ok: false, detail: 'package.json is not a JSON object', issues: [], fixable: false };
  }
  const issues = [];
  if (pkg.name !== PACKAGE_META.name) issues.push('name is not ' + PACKAGE_META.name);
  if (pkg.license !== PACKAGE_META.license) issues.push('license is not ' + PACKAGE_META.license);
  if (pkg.author !== PACKAGE_META.author) issues.push('author is not ' + PACKAGE_META.author);
  const repo = pkg.repository && typeof pkg.repository === 'object' && !Array.isArray(pkg.repository) ? pkg.repository : null;
  if (!repo) issues.push('repository is missing');
  else {
    if (repo.type !== PACKAGE_META.repositoryType) issues.push('repository type is not ' + PACKAGE_META.repositoryType);
    if (repo.url !== PACKAGE_META.repositoryUrl) issues.push('repository url is not ' + PACKAGE_META.repositoryUrl);
  }
  const engines = pkg.engines && typeof pkg.engines === 'object' && !Array.isArray(pkg.engines) ? pkg.engines : null;
  if (!engines) issues.push('engines is missing');
  else if (engines.node !== PACKAGE_META.nodeEngine) issues.push('engines.node is not ' + PACKAGE_META.nodeEngine);
  if (pkg.private !== true) issues.push('private is not true');
  const ok = issues.length === 0;
  return { ok, detail: ok ? 'package.json metadata is current' : issues.join('; '), issues, fixable: true };
}

function versionAtLeast(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const d = (Number.isFinite(x[i]) ? x[i] : 0) - (Number.isFinite(y[i]) ? y[i] : 0);
    if (d !== 0) return d > 0;
  }
  return true;
}

// The research notes index: every note names its version and every CHANGELOG
// version from 6.75.0 on has its note in docs/research/.
function scanResearchNotes(rootDir, reader) {
  const file = path.join(rootDir, 'CHANGELOG.md');
  if (!exists(file)) return { ok: false, hits: ['CHANGELOG.md is missing'], detail: 'CHANGELOG.md is missing' };
  const text = reader ? reader.lf(file) : readLf(file);
  const versions = [];
  const headingRe = /^## (\d+\.\d+\.\d+)(?:\s|$)/;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const m = headingRe.exec(lines[i]);
    if (m && !versions.includes(m[1])) versions.push(m[1]);
  }
  const recent = versions.filter((v) => versionAtLeast(v, RESEARCH_COVER_FROM));
  const hits = [];
  for (const v of recent) {
    if (!exists(path.join(rootDir, 'docs', 'research', 'round-' + v + '.md'))) hits.push('docs/research/round-' + v + '.md is missing');
  }
  const dir = path.join(rootDir, 'docs', 'research');
  if (!exists(dir)) hits.push('docs/research is missing');
  else {
    const names = fs.readdirSync(dir).filter((n) => /^round-.*\.md$/.test(n)).sort();
    for (const name of names) {
      const v = name.slice('round-'.length, -'.md'.length);
      const rel = 'docs/research/' + name;
      if (!/^\d+\.\d+\.\d+$/.test(v)) {
        hits.push(rel + ' has a bad name');
        continue;
      }
      const note = reader ? reader.lf(path.join(dir, name)) : readLf(path.join(dir, name));
      if (!note.includes(v)) hits.push(rel + ' does not name ' + v);
    }
  }
  const ok = hits.length === 0;
  return {
    ok,
    hits: hits.slice(0, 8),
    detail: ok ? 'all ' + recent.length + ' recent research notes match the CHANGELOG' : hits.slice(0, 8).join('; '),
  };
}

// The release workflow is the last step of every release: it must keep the tag
// check against package.json, the build, the tests, the checksum check and the
// upload of the three release files.
function scanReleaseWorkflow(rootDir, reader) {
  const file = path.join(rootDir, '.github', 'workflows', 'release.yml');
  if (!exists(file)) return { ok: false, detail: 'release workflow is missing', hits: ['release.yml is missing'] };
  const text = reader ? reader.lf(file) : readLf(file);
  const need = [
    ["tags: ['v*']", 'tag trigger v*'],
    ['npm run build', 'build step'],
    ['npm run check', 'check step'],
    ['GITHUB_REF_NAME', 'tag name check'],
    ['package.json', 'package version check'],
    ['sha256sum -c SHA256SUMS.txt', 'checksum check'],
    ['gh release upload', 'asset upload'],
    ['slither-wraith.user.js', 'user script asset'],
    ['slither-wraith.meta.js', 'meta asset'],
    ['SHA256SUMS.txt', 'checksums asset'],
  ];
  const missing = [];
  for (const [needle, label] of need) {
    if (!text.includes(needle)) missing.push('release.yml has no ' + label);
  }
  const ok = missing.length === 0;
  return {
    ok,
    hits: missing.slice(0, 8),
    detail: ok ? 'release workflow keeps the tag check, build, tests, checksums and the three assets' : missing.slice(0, 8).join('; '),
  };
}

// Trailing spaces and a missing final newline are easy to add by accident and
// make diffs noisy, so the agent keeps repo text files clean.
function scanWhitespace(rootDir, reader, list) {
  const files = list || repoTextFiles(rootDir);
  const read = reader ? (file) => reader.lf(file) : readLf;
  const hits = [];
  let scanned = 0;
  for (const rel of files) {
    const text = read(path.join(rootDir, rel));
    if (!text) continue;
    scanned += 1;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
      if (/[ \t]+$/.test(lines[i])) hits.push(relName(rel) + ':' + (i + 1) + ': trailing space');
    }
    if (hits.length < 8 && !text.endsWith('\n')) hits.push(relName(rel) + ': no final newline');
    if (hits.length >= 8) break;
  }
  return { files: scanned, hits: hits.slice(0, 8) };
}

function fixWhitespaceText(text) {
  const trimmed = String(text || '').split('\n').map((line) => line.replace(/[ \t]+$/, '')).join('\n');
  return trimmed.replace(/\n*$/, '\n');
}

function runUnitTests(rootDir, options) {
  const opts = options || {};
  const files = listTestFiles(rootDir);
  if (opts.skipTests || !files.length) {
    return {
      tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: opts.skipTests ? 'skipped' : 'node --test' },
      errors: [],
    };
  }
  const env = Object.assign({}, process.env);
  // A test runner child that spawns node --test again would skip every file.
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], {
    cwd: rootDir,
    env,
    encoding: 'utf8',
    timeout: 180000,
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
  });
  const out = String(run.stdout || '') + '\n' + String(run.stderr || '');
  const num = (label) => {
    const m = new RegExp('^# ' + label + ' (\\d+)$', 'm').exec(out);
    return m ? Number(m[1]) : 0;
  };
  const errors = [];
  const notOk = out.match(/^not ok \d+ - .+$/gm) || [];
  for (let i = 0; i < notOk.length && errors.length < 5; i += 1) {
    errors.push(notOk[i].replace(/^not ok \d+ - /, 'test failed: ').slice(0, 200));
  }
  if (run.error) errors.unshift('tests: ' + String(run.error.message || run.error).slice(0, 200));
  return {
    tests: {
      total: num('tests'),
      passed: num('pass'),
      failed: num('fail'),
      skipped: num('skipped'),
      command: 'node --test tests/*.test.js',
    },
    errors,
  };
}

function scanEnglish(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const files = [];
  for (const name of ['README.md', 'CHANGELOG.md', 'SECURITY.md', 'package.json', path.join('docs', 'PANEL.md')]) {
    if (exists(path.join(rootDir, name))) files.push(name);
  }
  const researchDir = path.join(rootDir, 'docs', 'research');
  if (exists(researchDir)) {
    for (const name of fs.readdirSync(researchDir).filter((n) => n.endsWith('.md')).sort()) {
      files.push(path.join('docs', 'research', name));
    }
  }
  const srcDir = path.join(rootDir, 'src');
  if (exists(srcDir)) {
    for (const name of fs.readdirSync(srcDir).filter((n) => n.endsWith('.js')).sort()) {
      files.push(path.join('src', name));
    }
  }
  const toolsDir = path.join(rootDir, 'tools');
  if (exists(toolsDir)) {
    for (const name of fs.readdirSync(toolsDir).filter((n) => /\.(js|mjs)$/.test(n)).sort()) {
      files.push(path.join('tools', name));
    }
  }
  const hits = [];
  const cliRel = path.join('tools', 'agent-cli.mjs');
  for (const rel of files) {
    const lines = read(path.join(rootDir, rel)).split('\n');
    for (let i = 0; i < lines.length && hits.length < 8; i += 1) {
      const line = lines[i];
      if (rel === cliRel && (line.includes('const SPANISH_CHARS') || line.includes('const SPANISH_WORDS'))) continue;
      if (SPANISH_CHARS.test(line)) {
        hits.push(rel + ':' + (i + 1) + ': non-English character');
        continue;
      }
      const m = SPANISH_WORDS.exec(line);
      if (m) hits.push(rel + ':' + (i + 1) + ': ' + m[0]);
    }
  }
  return { files: files.length, hits };
}

function readCi(rootDir, options, cachedMemory) {
  const opts = options || {};
  const dir = path.join(rootDir, '.github', 'workflows');
  const workflows = exists(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
  const repo = CI_REPO;
  const clock = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
  if (workflows.length && !opts.skipCi && process.env.AGENT_OFFLINE !== '1') {
    const cache = cachedMemory && cachedMemory.ci_cache;
    if (!opts.refreshCi && cache && cache.repo === repo && cache.last && cache.at) {
      const age = Date.parse(clock()) - Date.parse(cache.at);
      if (Number.isFinite(age) && age >= 0 && age < CI_CACHE_MS) {
        return { workflows, repo, last: cache.last, cached: true, at: cache.at };
      }
    }
    let fresh = null;
    try {
      if (typeof opts.fetchCi === 'function') {
        fresh = opts.fetchCi(repo);
      } else {
        const run = spawnSync('gh', ['run', 'list', '--repo', repo, '--limit', '1', '--json', 'status,conclusion,headSha,workflowName'], {
          encoding: 'utf8',
          timeout: 5000,
          windowsHide: true,
        });
        if (run.status === 0 && run.stdout) {
          const rows = JSON.parse(run.stdout);
          if (Array.isArray(rows) && rows.length) {
            fresh = {
              status: rows[0].status || 'unknown',
              conclusion: rows[0].conclusion || 'unknown',
              headSha: rows[0].headSha || '',
              workflow: rows[0].workflowName || '',
            };
          }
        }
      }
    } catch (_) {
      fresh = null;
    }
    if (fresh && typeof fresh === 'object') {
      return {
        workflows,
        repo,
        last: {
          status: String(fresh.status || 'unknown'),
          conclusion: String(fresh.conclusion || 'unknown'),
          headSha: String(fresh.headSha || ''),
          workflow: String(fresh.workflow || fresh.workflowName || ''),
        },
        cached: false,
        at: clock(),
      };
    }
    if (cache && cache.repo === repo && cache.last && cache.at) {
      return { workflows, repo, last: cache.last, cached: true, at: cache.at };
    }
  }
  return { workflows, repo, last: 'unknown', cached: false, at: '' };
}

function countDeps(rootDir, pkg) {
  const groups = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
  let missing = 0;
  let pinned = 0;
  let declared = 0;
  for (const group of groups) {
    const deps = pkg && pkg[group] && typeof pkg[group] === 'object' ? pkg[group] : {};
    for (const name of Object.keys(deps)) {
      declared += 1;
      const spec = String(deps[name] || '');
      if (/^\d/.test(spec)) pinned += 1;
      if (!exists(path.join(rootDir, 'node_modules', name))) missing += 1;
    }
  }
  return { missing, outdated: 0, pinned, declared };
}

function readPkg(rootDir) {
  try {
    return JSON.parse(readText(path.join(rootDir, 'package.json')));
  } catch (_) {
    return {};
  }
}

// Hash of every file that can change the unit test result. A matching hash
// lets observe reuse the saved result instead of running the whole suite.
function testFingerprint(rootDir, reader) {
  const read = reader ? (file) => reader.lf(file) : readLf;
  const hash = crypto.createHash('sha256');
  const files = [];
  for (const rel of ['package.json', path.join('tools', 'build.js'), path.join('tools', 'agent-cli.mjs')]) {
    if (exists(path.join(rootDir, rel))) files.push(rel);
  }
  const srcDir = path.join(rootDir, 'src');
  if (exists(srcDir)) {
    for (const name of fs.readdirSync(srcDir).filter((n) => n.endsWith('.js')).sort()) {
      files.push(path.join('src', name));
    }
  }
  const testsDir = path.join(rootDir, 'tests');
  if (exists(testsDir)) {
    for (const name of fs.readdirSync(testsDir).filter((n) => n.endsWith('.test.js')).sort()) {
      files.push(path.join('tests', name));
    }
  }
  for (const rel of files) {
    hash.update(rel);
    hash.update('\u0000');
    hash.update(read(path.join(rootDir, rel)));
    hash.update('\u0000');
  }
  return hash.digest('hex');
}

function minNodeVersion(pkg) {
  const m = /(\d+)/.exec(String((pkg && pkg.engines && pkg.engines.node) || ''));
  return m ? Number(m[1]) : 22;
}

function readCiNode(rootDir, pkg) {
  const dir = path.join(rootDir, '.github', 'workflows');
  const files = exists(dir) ? fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort() : [];
  const need = minNodeVersion(pkg);
  const bad = [];
  const versions = [];
  for (const name of files) {
    const text = readLf(path.join(dir, name));
    if (!text.includes('setup-node')) continue;
    const found = [...text.matchAll(/node-version:\s*['"]?(\d+)/g)].map((x) => Number(x[1]));
    if (!found.length) {
      bad.push(name + ' has setup-node without node-version');
      continue;
    }
    for (const v of found) {
      versions.push(v);
      if (v < need) bad.push(name + ' uses Node ' + v + ' (needs ' + need + '+)');
    }
  }
  if (!versions.length && !bad.length) bad.push('no workflow sets a Node version');
  return {
    ok: bad.length === 0,
    need,
    versions,
    bad,
    detail: bad.length ? bad.join('; ') : 'workflows use Node ' + Math.min(...versions) + ' (min ' + need + ')',
  };
}

function ensureNodeVersion(text, need) {
  if (/node-version:\s*['"]?\d+/.test(text)) {
    return text.replace(/node-version:\s*['"]?\d+(?:\.\d+)?['"]?/g, (line) => {
      const m = /(\d+)/.exec(line);
      return m && Number(m[1]) < need ? 'node-version: ' + need : line;
    });
  }
  const lines = text.split('\n');
  const idx = lines.findIndex((l) => l.includes('actions/setup-node'));
  if (idx < 0) return text;
  const stepIndent = /^(\s*)/.exec(lines[idx])[1];
  const nextLine = lines[idx + 1] || '';
  if (/^\s*with:\s*$/.test(nextLine)) {
    const withIndent = /^(\s*)/.exec(nextLine)[1];
    lines.splice(idx + 2, 0, withIndent + '  node-version: ' + need);
  } else {
    lines.splice(idx + 1, 0, stepIndent + '  with:', stepIndent + '    node-version: ' + need);
  }
  return lines.join('\n');
}

export function createNodeAgent(rootDir, options) {
  const root = path.resolve(rootDir || REPO_ROOT);
  const opts = options || {};
  const clock = typeof opts.now === 'function' ? opts.now : () => new Date().toISOString();
  const memoryPath = path.join(root, MEMORY_FILE);
  const reportPath = path.join(root, REPORT_FILE);

  function readMemory() {
    if (!exists(memoryPath)) return null;
    try {
      return JSON.parse(readLf(memoryPath));
    } catch (_) {
      return { version: 0, bad: true };
    }
  }

  function writeMemory(mem) {
    fs.mkdirSync(path.dirname(memoryPath), { recursive: true });
    const tmp = memoryPath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(mem, null, 2) + '\n');
    fs.renameSync(tmp, memoryPath);
    return true;
  }

  function observe(observeOptions) {
    const o = Object.assign({}, opts, observeOptions || {});
    const reader = makeReader();
    const textFiles = repoTextFiles(root);
    const pkgRaw = reader.text(path.join(root, 'package.json'));
    let pkg = {};
    try { pkg = JSON.parse(pkgRaw); } catch (_) { pkg = {}; }
    const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';

    const headerSrc = reader.lf(path.join(root, 'src', '000-header.js'));
    const keysSrc = reader.lf(path.join(root, 'src', '010-update-keys.js'));
    const headerVersion = parseVersion(headerSrc);
    const constVersion = parseVersionConst(keysSrc);
    const metaText = reader.lf(path.join(root, 'slither-wraith.meta.js'));
    const scriptText = reader.lf(path.join(root, 'slither-wraith.user.js'));
    const metaVersion = parseVersion(metaText);
    const scriptVersion = parseVersion(build.headerOf(scriptText));
    const scriptConst = parseVersionConst(scriptText);

    const versionBad = [];
    if (!version) versionBad.push('package.json has no version');
    else {
      if (headerVersion !== version) versionBad.push('header ' + (headerVersion || 'missing'));
      if (constVersion !== version) versionBad.push('const ' + (constVersion || 'missing'));
      if (metaVersion !== version) versionBad.push('meta ' + (metaVersion || 'missing'));
      if (scriptVersion !== version) versionBad.push('bundle header ' + (scriptVersion || 'missing'));
      if (scriptConst !== version) versionBad.push('bundle const ' + (scriptConst || 'missing'));
    }
    const versionOk = versionBad.length === 0;

    let expected = null;
    let buildError = '';
    try {
      expected = build.plan(root);
    } catch (err) {
      buildError = err && err.message ? err.message : String(err);
    }
    const sumsText = reader.lf(path.join(root, 'SHA256SUMS.txt'));
    let freshBad = [];
    if (buildError) freshBad.push(buildError);
    else {
      if (scriptText !== expected.source) freshBad.push('slither-wraith.user.js is stale');
      if (metaText !== expected.meta) freshBad.push('slither-wraith.meta.js is stale');
    }
    const buildOk = freshBad.length === 0;

    let sumsOk = false;
    let sumsDetail = 'SHA256SUMS.txt is missing';
    if (exists(path.join(root, 'slither-wraith.user.js')) && exists(path.join(root, 'slither-wraith.meta.js'))) {
      const lines = sumsText.split('\n').filter((l) => l.trim());
      const hasUser = lines.some((l) => l === sha256(scriptText) + '  slither-wraith.user.js');
      const hasMeta = lines.some((l) => l === sha256(metaText) + '  slither-wraith.meta.js');
      sumsOk = hasUser && hasMeta && lines.length === 2;
      sumsDetail = sumsOk ? 'SHA256SUMS.txt matches the script and meta' : 'SHA256SUMS.txt does not match the built files';
    }

    const memoryRaw = readMemory();
    const cachedMemory = core.sanitizeMemory(memoryRaw);
    const fingerprint = o.skipTests ? '' : testFingerprint(root, reader);
    const testCache = cachedMemory.test_cache;
    const nowMs = Date.parse(clock());
    const cacheAge = testCache && typeof testCache.at === 'string' ? nowMs - Date.parse(testCache.at) : NaN;
    const useCache = !o.skipTests && !!fingerprint && !!testCache && testCache.fp === fingerprint && testCache.failed === 0 && testCache.total > 0 && Number.isFinite(cacheAge) && cacheAge >= 0 && cacheAge < TEST_CACHE_MS;
    let testRun;
    let testMs = 0;
    if (useCache) {
      testRun = {
        tests: {
          total: testCache.total,
          passed: testCache.passed,
          failed: 0,
          skipped: testCache.skipped || 0,
          command: 'node --test tests/*.test.js (cached)',
          cached: true,
          cached_at: testCache.at,
          fingerprint: fingerprint,
          ms: 0,
        },
        errors: [],
      };
    } else {
      const testStarted = Date.now();
      testRun = runUnitTests(root, o);
      testMs = Math.max(0, Date.now() - testStarted);
      testRun.tests.cached = false;
      testRun.tests.ms = testMs;
      if (fingerprint) testRun.tests.fingerprint = fingerprint;
    }
    const tests = testRun.tests;
    const testsSkipped = tests.command === 'skipped';
    const testsOk = testsSkipped || (tests.total > 0 && tests.failed === 0);

    const readme = reader.lf(path.join(root, 'README.md'));
    const panelDoc = reader.lf(path.join(root, 'docs', 'PANEL.md'));
    const security = reader.lf(path.join(root, 'SECURITY.md'));
    const changelog = reader.lf(path.join(root, 'CHANGELOG.md'));
    const researchRel = path.join('docs', 'research', 'round-' + (version || '0.0.0') + '.md');
    const research = reader.lf(path.join(root, researchRel));
    const lineEndings = scanLineEndings(root, reader, textFiles);
    const lineEndingsOk = lineEndings.hits.length === 0;
    const secrets = scanSecrets(root, reader, textFiles);
    const secretsOk = secrets.hits.length === 0;
    const sourceLayout = scanSourceLayout(root, readme);
    const ciPins = scanCiPins(root, reader);
    const ciPinsOk = ciPins.hits.length === 0;
    const scriptSyntax = checkScriptSyntax(root, reader);
    const wfTimeouts = scanWorkflowTimeouts(root, reader);
    const wfPermissions = scanWorkflowPermissions(root, reader);
    const userscriptMeta = scanUserscriptMeta(root, reader);
    const wfSafety = scanWorkflowSafety(root, reader);
    const wfConcurrency = scanWorkflowConcurrency(root, reader);
    const gitignore = scanGitignore(root, reader);
    const whitespace = scanWhitespace(root, reader, textFiles);
    const whitespaceOk = whitespace.hits.length === 0;
    const docsLinks = scanDocLinks(root, reader);
    const packageScripts = scanPackageScripts(root, reader, pkg);
    const testFocus = scanTestFocus(root, reader);
    const toolPaths = scanToolPaths(root, reader, pkg);
    const releaseWorkflow = scanReleaseWorkflow(root, reader);
    const checkWorkflow = scanCheckWorkflow(root, reader);
    const changelogFormat = scanChangelogFormat(root, reader);
    const docsResearch = scanDocsResearch(root, reader);
    const packageMeta = scanPackageMeta(root, reader);
    const researchNotes = scanResearchNotes(root, reader);
    const changelogHead = parseChangelogHead(changelog, version);
    const changelogEntryOk = changelogHead.ok;

    const readmeBad = [];
    if (!readme) readmeBad.push('README.md is missing');
    else if (version) {
      if (!readme.includes('Current version: **' + version + '**')) readmeBad.push('README current version is not ' + version);
      if (!readme.includes('Download-v' + version + '-')) readmeBad.push('README badge version is not ' + version);
      if (tests.total > 0 && !readme.includes('# syntax, version sync and ' + tests.total + ' unit tests')) {
        readmeBad.push('README test count is not ' + tests.total);
      }
    }
    const readmeOk = readmeBad.length === 0;

    const agentDocsBad = [];
    if (!readme.includes('## Repo agent')) agentDocsBad.push('README has no Repo agent section');
    for (const note of README_AGENT_NOTES) {
      if (!readme.includes(note.token)) agentDocsBad.push(note.label);
    }
    if (!panelDoc.includes('sob-agent')) agentDocsBad.push('PANEL has no agent line');
    if (!panelDoc.includes('sl.agent')) agentDocsBad.push('PANEL has no sl.agent key');
    for (const note of PANEL_AGENT_NOTES) {
      if (!panelDoc.includes(note.token)) agentDocsBad.push(note.label);
    }
    if (!security.includes('sl.agent')) agentDocsBad.push('SECURITY has no sl.agent key');
    if (!security.includes('tools/agent-cli.mjs')) agentDocsBad.push('SECURITY has no CLI note');
    if (!security.includes('secrets')) agentDocsBad.push('SECURITY has no secrets check note');
    if (!security.includes('line_endings') && !security.includes('line endings')) agentDocsBad.push('SECURITY has no line endings note');
    if (!security.includes('source_layout')) agentDocsBad.push('SECURITY has no source layout check note');
    if (!security.includes('ci_pins')) agentDocsBad.push('SECURITY has no CI pins check note');
    if (!security.includes('workflow_timeouts')) agentDocsBad.push('SECURITY has no workflow timeouts check note');
    if (!security.includes('script_syntax')) agentDocsBad.push('SECURITY has no script syntax check note');
    if (!security.includes('low_bound')) agentDocsBad.push('SECURITY has no low bound note');
    if (!security.includes('userscript_meta')) agentDocsBad.push('SECURITY has no userscript meta check note');
    if (!security.includes('workflow_safety')) agentDocsBad.push('SECURITY has no workflow safety check note');
    if (!security.includes('whitespace')) agentDocsBad.push('SECURITY has no whitespace check note');
    if (!security.includes('hit_trend')) agentDocsBad.push('SECURITY has no hit trend note');
    if (!security.includes('docs_links')) agentDocsBad.push('SECURITY has no docs links check note');
    if (!security.includes('package_scripts')) agentDocsBad.push('SECURITY has no package scripts check note');
    if (!security.includes('test_focus')) agentDocsBad.push('SECURITY has no test focus check note');
    if (!security.includes('checks_ms')) agentDocsBad.push('SECURITY has no checks_ms note');
    if (!security.includes('left_ms')) agentDocsBad.push('SECURITY has no left_ms note');
    if (!security.includes('tool_paths')) agentDocsBad.push('SECURITY has no tool paths check note');
    if (!security.includes('release_workflow')) agentDocsBad.push('SECURITY has no release workflow check note');
    if (!security.includes('fix_docs_links')) agentDocsBad.push('SECURITY has no docs links fix note');
    if (!security.includes('explore_scale')) agentDocsBad.push('SECURITY has no explore_scale note');
    if (!security.includes('last_ok')) agentDocsBad.push('SECURITY has no last_ok note');
    if (!security.includes('last_fail')) agentDocsBad.push('SECURITY has no last_fail note');
    if (!security.includes('fix_tool_paths')) agentDocsBad.push('SECURITY has no tool paths fix note');
    if (!security.includes('changelog_format')) agentDocsBad.push('SECURITY has no changelog format check note');
    if (!security.includes('check_workflow')) agentDocsBad.push('SECURITY has no check workflow note');
    if (!security.includes('exploreScaleFor')) agentDocsBad.push('SECURITY has no scope explore note');
    if (!security.includes('docs_research')) agentDocsBad.push('SECURITY has no research notes check note');
    if (!security.includes('chosen_margin')) agentDocsBad.push('SECURITY has no chosen_margin note');
    if (!security.includes('chosen_explore_scale')) agentDocsBad.push('SECURITY has no chosen_explore_scale note');
    if (!security.includes('package_meta')) agentDocsBad.push('SECURITY has no package meta check note');
    if (!security.includes('fix_package_meta')) agentDocsBad.push('SECURITY has no package meta fix note');
    if (!security.includes('research_notes')) agentDocsBad.push('SECURITY has no research notes index note');
    if (!security.includes('last_fail_detail')) agentDocsBad.push('SECURITY has no last fail detail note');
    if (!security.includes('last_ok_detail')) agentDocsBad.push('SECURITY has no last ok detail note');
    if (!security.includes('workflow_concurrency')) agentDocsBad.push('SECURITY has no workflow concurrency check note');
    if (!security.includes('fix_workflow_concurrency')) agentDocsBad.push('SECURITY has no workflow concurrency fix note');
    if (!security.includes('momentumBonus')) agentDocsBad.push('SECURITY has no momentum note');
    if (!security.includes('chosen_momentum')) agentDocsBad.push('SECURITY has no chosen_momentum note');
    if (!security.includes('blocks')) agentDocsBad.push('SECURITY has no blocks note');
    if (!security.includes('recoveries')) agentDocsBad.push('SECURITY has no recoveries note');
    if (!security.includes('gitignore')) agentDocsBad.push('SECURITY has no gitignore check note');
    if (!security.includes('fix_gitignore')) agentDocsBad.push('SECURITY has no gitignore fix note');
    if (!security.includes('retryBonus')) agentDocsBad.push('SECURITY has no retry bonus note');
    if (!security.includes('chosen_retry')) agentDocsBad.push('SECURITY has no chosen_retry note');
    const agentDocsOk = agentDocsBad.length === 0;

    const releaseBad = [];
    if (!version || !changelog.includes('## ' + version)) releaseBad.push('CHANGELOG has no ' + (version || 'current') + ' entry');
    if (!version || !research || !research.includes(version)) releaseBad.push('missing ' + researchRel);
    const releaseOk = releaseBad.length === 0;

    const english = scanEnglish(root, reader);
    const englishOk = english.hits.length === 0;

    const nowIso = clock();
    const memRawText = reader.lf(memoryPath);
    let parsedMemory = null;
    let memoryOk = false;
    let memoryDetail = 'memory file is missing';
    if (exists(memoryPath)) {
      try {
        parsedMemory = JSON.parse(memRawText);
        const valid = core.validateMemory(parsedMemory);
        memoryOk = valid.ok;
        memoryDetail = valid.ok ? 'memory is valid' : 'memory file is invalid: ' + valid.detail;
      } catch (_) {
        parsedMemory = null;
        memoryOk = false;
        memoryDetail = 'memory file is not valid JSON';
      }
    }
    let healthOk = false;
    let healthDetail = 'memory is missing';
    if (memoryOk && parsedMemory) {
      const health = core.memoryHealth(parsedMemory, nowIso);
      healthOk = health.ok;
      healthDetail = health.detail;
    } else if (exists(memoryPath)) {
      healthDetail = 'memory is invalid';
    }

    const ci = readCi(root, Object.assign({}, o, { now: clock, fetchCi: opts.fetchCi }), cachedMemory);
    const ciOk = ci.workflows.includes('check.yml') && ci.workflows.includes('release.yml');
    const ciDetail = ciOk ? 'workflows ' + ci.workflows.join(', ') : 'missing check.yml or release.yml';
    const ciNode = readCiNode(root, pkg);

    const checks = [
      { name: 'version_sync', ok: versionOk, detail: versionOk ? 'version ' + version + ' everywhere' : versionBad.join('; ') },
      { name: 'build_fresh', ok: buildOk, detail: buildOk ? 'script and meta match src/' : freshBad.join('; ') },
      { name: 'script_syntax', ok: scriptSyntax.ok, detail: scriptSyntax.detail },
      { name: 'userscript_meta', ok: userscriptMeta.ok, detail: userscriptMeta.detail, url_bad: userscriptMeta.url_bad, key_bad: userscriptMeta.key_bad },
      { name: 'checksums', ok: sumsOk, detail: sumsDetail },
      { name: 'line_endings', ok: lineEndingsOk, detail: lineEndingsOk ? 'all ' + lineEndings.files + ' text files use LF' : lineEndings.hits.join('; ') },
      { name: 'whitespace', ok: whitespaceOk, detail: whitespaceOk ? 'all ' + whitespace.files + ' text files are clean' : whitespace.hits.join('; ') },
      { name: 'gitignore', ok: gitignore.ok, detail: gitignore.detail, missing: gitignore.missing, fixable: gitignore.fixable },
      { name: 'secrets', ok: secretsOk, detail: secretsOk ? 'no secret-like tokens in ' + secrets.files + ' files' : secrets.hits.join('; ') },
      { name: 'source_layout', ok: sourceLayout.ok, detail: sourceLayout.detail },
      { name: 'docs_links', ok: docsLinks.ok, detail: docsLinks.detail, broken: docsLinks.broken },
      { name: 'ci_pins', ok: ciPinsOk, detail: ciPinsOk ? 'all ' + ciPins.total + ' workflow actions are pinned to a commit SHA' : ciPins.hits.join('; ') },
      { name: 'changelog_entry', ok: changelogEntryOk, detail: changelogHead.detail },
      { name: 'changelog_format', ok: changelogFormat.ok, detail: changelogFormat.detail },
      { name: 'tests', ok: testsOk, detail: testsSkipped ? 'tests skipped' : tests.total ? tests.passed + '/' + tests.total + ' tests passed' + (tests.failed ? ', ' + tests.failed + ' failed' : '') + (tests.cached ? ' (cached)' : '') : 'no tests ran' },
      { name: 'test_focus', ok: testFocus.ok, detail: testFocus.detail },
      { name: 'readme_truth', ok: readmeOk, detail: readmeOk ? 'README version and test count are current' : readmeBad.join('; ') },
      { name: 'agent_docs', ok: agentDocsOk, detail: agentDocsOk ? 'README, PANEL and SECURITY cover the repo agent' : agentDocsBad.join('; ') },
      { name: 'release_docs', ok: releaseOk, detail: releaseOk ? 'CHANGELOG and research note are current' : releaseBad.join('; ') },
      { name: 'docs_research', ok: docsResearch.ok, detail: docsResearch.detail },
      { name: 'package_meta', ok: packageMeta.ok, detail: packageMeta.detail, issues: packageMeta.issues, fixable: packageMeta.fixable },
      { name: 'research_notes', ok: researchNotes.ok, detail: researchNotes.detail, hits: researchNotes.hits },
      { name: 'release_workflow', ok: releaseWorkflow.ok, detail: releaseWorkflow.detail },
      { name: 'check_workflow', ok: checkWorkflow.ok, detail: checkWorkflow.detail },
      { name: 'english', ok: englishOk, detail: englishOk ? 'no Spanish leftovers in ' + english.files + ' files' : english.hits.join('; ') },
      { name: 'memory_valid', ok: memoryOk, detail: memoryDetail },
      { name: 'memory_health', ok: healthOk, detail: healthDetail },
      { name: 'ci_workflows', ok: ciOk, detail: ciDetail },
      { name: 'ci_node', ok: ciNode.ok, detail: ciNode.detail },
      { name: 'package_scripts', ok: packageScripts.ok, detail: packageScripts.detail, missing_required: packageScripts.missing_required, missing_refs: packageScripts.missing_refs },
      { name: 'tool_paths', ok: toolPaths.ok, detail: toolPaths.detail, broken: toolPaths.broken },
      { name: 'workflow_timeouts', ok: wfTimeouts.ok, detail: wfTimeouts.detail },
      { name: 'workflow_permissions', ok: wfPermissions.ok, detail: wfPermissions.detail },
      { name: 'workflow_safety', ok: wfSafety.ok, detail: wfSafety.detail },
      { name: 'workflow_concurrency', ok: wfConcurrency.ok, detail: wfConcurrency.detail, issues: wfConcurrency.issues, fixable: wfConcurrency.fixable },
    ];

    const errors = [];
    const pushError = (msg) => {
      const text = String(msg || '').slice(0, 200);
      if (text && errors.length < 10 && !errors.includes(text)) errors.push(text);
    };
    for (const c of checks) if (!c.ok) pushError(c.name + ': ' + c.detail);
    for (const e of testRun.errors) pushError(e);
    const mem = cachedMemory;
    for (let i = mem.history.length - 1; i >= 0 && errors.length < 10; i -= 1) {
      const h = mem.history[i];
      if (!h.ok) pushError(h.kind + ' (' + h.context + '): ' + h.detail);
    }

    return {
      version,
      tests,
      checks,
      ci: { workflows: ci.workflows, last: ci.last, cached: ci.cached, at: ci.at, repo: ci.repo },
      errors: errors.slice(0, 10),
      deps: countDeps(root, pkg),
      timestamp: clock(),
    };
  }

  function ruleList() {
    const check = (obs, name) => core.checkOf(obs, name);
    return [
      (obs) => {
        const c = check(obs, 'version_sync');
        if (!c || c.ok) return null;
        return { kind: 'sync_version', context: 'version', title: 'sync version lines', reason: 'version lines do not match package.json', base: 0.95, expected: 'header and VERSION match package.json' };
      },
      (obs) => {
        const c = check(obs, 'build_fresh');
        if (!c || c.ok) return null;
        return { kind: 'build_bundle', context: 'bundle', title: 'rebuild the userscript', reason: 'the built script or meta is stale', base: 0.9, expected: 'script and meta match src/' };
      },
      (obs) => {
        const c = check(obs, 'memory_valid');
        if (!c || c.ok) return null;
        return { kind: 'repair_memory', context: 'memory', title: 'repair agent memory', reason: 'memory file is missing or invalid', base: 0.85, expected: '.agent/memory.json is valid' };
      },
      (obs) => {
        const mv = check(obs, 'memory_valid');
        const mh = check(obs, 'memory_health');
        if (!mv || !mv.ok || !mh || mh.ok) return null;
        return { kind: 'prune_memory', context: 'memory', title: 'prune agent memory', reason: 'memory has expired blocks, old caches or a long history', base: 0.5, expected: 'memory has no expired blocks, old caches and a short history' };
      },
      (obs) => {
        const c = check(obs, 'checksums');
        if (!c || c.ok) return null;
        return { kind: 'refresh_checksums', context: 'SHA256SUMS.txt', title: 'refresh checksums', reason: 'SHA256SUMS.txt does not match the built files', base: 0.8, expected: 'SHA256SUMS.txt matches the script and meta' };
      },
      (obs) => {
        const c = check(obs, 'line_endings');
        if (!c || c.ok) return null;
        return { kind: 'fix_line_endings', context: 'repo', title: 'fix line endings', reason: 'some repo files have CRLF line endings', base: 0.8, expected: 'every text file uses LF' };
      },
      (obs) => {
        const c = check(obs, 'whitespace');
        if (!c || c.ok) return null;
        return { kind: 'fix_whitespace', context: 'repo', title: 'fix whitespace', reason: 'some text files have trailing spaces or no final newline', base: 0.55, expected: 'every text file is clean' };
      },
      (obs) => {
        const c = check(obs, 'source_layout');
        if (!c || c.ok) return null;
        return { kind: 'fix_source_layout', context: 'README.md', title: 'fix the README source layout', reason: 'README source layout is missing or stale', base: 0.6, expected: 'README source layout lists every src file' };
      },
      (obs) => {
        const c = check(obs, 'docs_links');
        if (!c || c.ok || !Array.isArray(c.broken) || !c.broken.some((b) => b && b.next)) return null;
        return { kind: 'fix_docs_links', context: 'docs', title: 'fix the docs links', reason: 'a moved doc file can be found by its file name', base: 0.6, expected: 'relative links in the docs point to the moved files' };
      },
      (obs) => {
        const c = check(obs, 'docs_links');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'docs_links', title: 'write a check report for the docs links', reason: 'a relative link in the docs points to a missing file', base: 0.55, expected: '.agent/check-report.md lists the broken links' };
      },
      (obs) => {
        const c = check(obs, 'changelog_entry');
        if (!c || c.ok) return null;
        return { kind: 'fix_changelog_entry', context: 'CHANGELOG.md', title: 'fix the CHANGELOG top entry', reason: 'CHANGELOG does not start with the current version and date', base: 0.6, expected: 'CHANGELOG starts with the current version and date' };
      },
      (obs) => {
        const c = check(obs, 'changelog_format');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'changelog_format', title: 'write a check report for the CHANGELOG format', reason: 'a CHANGELOG heading is malformed, duplicated or out of order', base: 0.5, expected: '.agent/check-report.md lists the bad CHANGELOG entries' };
      },
      (obs) => {
        const c = check(obs, 'secrets');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'secrets', title: 'write a check report for the secrets check', reason: 'token-like strings were found in repo text', base: 0.76, expected: '.agent/check-report.md lists the file and line' };
      },
      (obs) => {
        const c = check(obs, 'script_syntax');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'script_syntax', title: 'write a check report for the script syntax', reason: 'the built userscript does not parse', base: 0.78, expected: '.agent/check-report.md lists the syntax error' };
      },
      (obs) => {
        const c = check(obs, 'userscript_meta');
        if (!c || c.ok || !Array.isArray(c.url_bad) || !c.url_bad.length) return null;
        return { kind: 'fix_meta_urls', context: 'src/000-header.js', title: 'fix the userscript update URLs', reason: 'the header update or download URL is wrong or missing', base: 0.75, expected: '@updateURL and @downloadURL point to the release files' };
      },
      (obs) => {
        const c = check(obs, 'userscript_meta');
        if (!c || c.ok || !Array.isArray(c.key_bad) || !c.key_bad.length) return null;
        return { kind: 'write_check_report', context: 'userscript_meta', title: 'write a check report for the userscript header', reason: 'the userscript header is missing required keys or matches', base: 0.55, expected: '.agent/check-report.md lists the missing header keys' };
      },
      (obs) => {
        const c = check(obs, 'ci_pins');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'ci_pins', title: 'write a check report for the CI pins check', reason: 'some workflow actions are not pinned to a commit SHA', base: 0.55, expected: '.agent/check-report.md lists the unpinned workflow actions' };
      },
      (obs) => {
        const c = check(obs, 'readme_truth');
        if (!c || c.ok) return null;
        const t = check(obs, 'tests');
        if (t && !t.ok) return null;
        return { kind: 'fix_readme_truth', context: 'README.md', title: 'fix README version and test count', reason: 'README version or test count is stale', base: 0.7, expected: 'README shows the current version and test count' };
      },
      (obs) => {
        const c = check(obs, 'agent_docs');
        if (!c || c.ok) return null;
        return { kind: 'fix_agent_docs', context: 'docs', title: 'fix agent docs', reason: 'agent docs are missing in README, panel map or security notes', base: 0.65, expected: 'README, PANEL and SECURITY cover the repo agent' };
      },
      (obs) => {
        const c = check(obs, 'ci_node');
        if (!c || c.ok) return null;
        return { kind: 'fix_ci_node', context: 'ci', title: 'fix the CI Node version', reason: 'a workflow uses an old Node version', base: 0.55, expected: 'workflows use the Node version from package.json' };
      },
      (obs) => {
        const c = check(obs, 'package_scripts');
        if (!c || c.ok || !Array.isArray(c.missing_required) || !c.missing_required.length) return null;
        return { kind: 'fix_package_scripts', context: 'package.json', title: 'fix the package.json scripts', reason: 'a standard package script is missing', base: 0.65, expected: 'package.json has the standard build, check, test:e2e and test:domains scripts' };
      },
      (obs) => {
        const c = check(obs, 'package_scripts');
        if (!c || c.ok || !Array.isArray(c.missing_refs) || !c.missing_refs.length) return null;
        return { kind: 'write_check_report', context: 'package_scripts', title: 'write a check report for the package scripts', reason: 'the docs or workflows run a script that package.json does not define', base: 0.55, expected: '.agent/check-report.md lists the missing scripts' };
      },
      (obs) => {
        const c = check(obs, 'test_focus');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'test_focus', title: 'write a check report for focused tests', reason: 'a test file has a focused or skipped test', base: 0.55, expected: '.agent/check-report.md lists the focused tests' };
      },
      (obs) => {
        const c = check(obs, 'tool_paths');
        if (!c || c.ok || !Array.isArray(c.broken) || !c.broken.some((b) => b && b.next)) return null;
        return { kind: 'fix_tool_paths', context: 'tools', title: 'fix the tool paths', reason: 'a tool file moved to the other extension', base: 0.6, expected: 'every node tools command points to an existing tool file' };
      },
      (obs) => {
        const c = check(obs, 'tool_paths');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'tool_paths', title: 'write a check report for the tool paths', reason: 'the docs or workflows call a tool file that is missing', base: 0.5, expected: '.agent/check-report.md lists the missing tool files' };
      },
      (obs) => {
        const c = check(obs, 'workflow_timeouts');
        if (!c || c.ok) return null;
        return { kind: 'fix_workflow_timeouts', context: '.github/workflows', title: 'fix workflow timeouts', reason: 'a workflow job has no timeout-minutes', base: 0.55, expected: 'every workflow job sets timeout-minutes' };
      },
      (obs) => {
        const c = check(obs, 'workflow_permissions');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'workflow_permissions', title: 'write a check report for workflow permissions', reason: 'a workflow has no top-level permissions block', base: 0.55, expected: '.agent/check-report.md lists the workflow without permissions' };
      },
      (obs) => {
        const c = check(obs, 'workflow_safety');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'workflow_safety', title: 'write a check report for workflow safety', reason: 'a workflow uses an unsafe trigger or expression', base: 0.55, expected: '.agent/check-report.md lists the unsafe workflow lines' };
      },
      (obs) => {
        const c = check(obs, 'workflow_concurrency');
        if (!c || c.ok || !c.fixable) return null;
        return { kind: 'fix_workflow_concurrency', context: 'check.yml', title: 'fix the workflow concurrency', reason: 'check.yml does not cancel stale runs on the same ref', base: 0.55, expected: 'check.yml cancels stale runs on the same ref' };
      },
      (obs) => {
        const c = check(obs, 'workflow_concurrency');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'workflow_concurrency', title: 'write a check report for the workflow concurrency', reason: 'a workflow has a concurrency problem', base: 0.5, expected: '.agent/check-report.md lists the workflow concurrency problems' };
      },
      (obs) => {
        const c = check(obs, 'gitignore');
        if (!c || c.ok || !c.fixable) return null;
        return { kind: 'fix_gitignore', context: '.gitignore', title: 'fix the .gitignore patterns', reason: 'the .gitignore file misses some ignore patterns', base: 0.55, expected: '.gitignore ignores node_modules, memory archives, logs and temp files' };
      },
      (obs) => {
        const c = check(obs, 'gitignore');
        if (!c || c.ok || c.fixable) return null;
        return { kind: 'write_check_report', context: 'gitignore', title: 'write a check report for the .gitignore check', reason: 'the .gitignore file has a problem', base: 0.5, expected: '.agent/check-report.md lists the .gitignore problem' };
      },
      (obs) => {
        const c = check(obs, 'release_docs');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'release_docs', title: 'write a check report for release docs', reason: 'release docs are missing', base: 0.4, expected: '.agent/check-report.md lists the missing docs' };
      },
      (obs) => {
        const c = check(obs, 'docs_research');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'docs_research', title: 'write a check report for the research notes', reason: 'a recent version has no research note', base: 0.5, expected: '.agent/check-report.md lists the missing research notes' };
      },
      (obs) => {
        const c = check(obs, 'package_meta');
        if (!c || c.ok || !c.fixable) return null;
        return { kind: 'fix_package_meta', context: 'package.json', title: 'fix package.json metadata', reason: 'package.json name, license, author, repository, engines or private is stale', base: 0.55, expected: 'package.json metadata matches the repo' };
      },
      (obs) => {
        const c = check(obs, 'package_meta');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'package_meta', title: 'write a check report for package.json metadata', reason: 'package.json metadata is stale or unreadable', base: 0.5, expected: '.agent/check-report.md lists the package.json metadata problems' };
      },
      (obs) => {
        const c = check(obs, 'research_notes');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'research_notes', title: 'write a check report for the research notes index', reason: 'a research note does not name its version or a recent version has no note', base: 0.5, expected: '.agent/check-report.md lists the research note problems' };
      },
      (obs) => {
        const c = check(obs, 'release_workflow');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'release_workflow', title: 'write a check report for the release workflow', reason: 'release.yml lost the tag check, build, tests, checksums or an asset', base: 0.5, expected: '.agent/check-report.md lists the missing release steps' };
      },
      (obs) => {
        const c = check(obs, 'check_workflow');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'check_workflow', title: 'write a check report for the CI workflow', reason: 'check.yml lost a trigger or a test step', base: 0.5, expected: '.agent/check-report.md lists the missing CI steps' };
      },
      (obs) => {
        const c = check(obs, 'english');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'english', title: 'write a check report for the English check', reason: 'Spanish leftovers were found', base: 0.45, expected: '.agent/check-report.md lists the lines' };
      },
      (obs) => {
        const c = check(obs, 'tests');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'tests', title: 'write a check report for the tests', reason: 'unit tests failed', base: 0.72, expected: '.agent/check-report.md lists the failing tests' };
      },
      (obs) => {
        const c = check(obs, 'ci_workflows');
        if (!c || c.ok) return null;
        return { kind: 'write_check_report', context: 'ci_workflows', title: 'write a check report for the CI workflows', reason: 'a CI workflow file is missing', base: 0.4, expected: '.agent/check-report.md lists the missing workflow' };
      },
    ];
  }

  function actionList() {
    return {
      sync_version: () => {
        const pkgPath = path.join(root, 'package.json');
        let pkg;
        try { pkg = JSON.parse(readText(pkgPath)); } catch (_) { pkg = null; }
        const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';
        if (!version) return { ok: false, changed: false, detail: 'package.json has no version' };
        const headerPath = path.join(root, 'src', '000-header.js');
        const keysPath = path.join(root, 'src', '010-update-keys.js');
        const header = readLf(headerPath);
        const keys = readLf(keysPath);
        if (!header || !keys) return { ok: false, changed: false, detail: 'src/000-header.js or src/010-update-keys.js is missing' };
        const nextHeader = /\/\/\s*@version\s+\S+/.test(header)
          ? header.replace(/(\/\/\s*@version\s+)\S+/, '$1' + version)
          : header;
        const nextKeys = /const VERSION = "[^"]+";/.test(keys)
          ? keys.replace(/const VERSION = "[^"]+";/, 'const VERSION = "' + version + '";')
          : keys;
        const changed = nextHeader !== header || nextKeys !== keys;
        if (changed) {
          if (nextHeader !== header) fs.writeFileSync(headerPath, nextHeader);
          if (nextKeys !== keys) fs.writeFileSync(keysPath, nextKeys);
        }
        return { ok: true, changed: changed, detail: changed ? 'synced @version and VERSION to ' + version : 'version lines already match ' + version };
      },
      build_bundle: () => {
        try {
          const res = build.build(root);
          return { ok: true, changed: res.changed, detail: res.changed ? 'rebuilt the script, meta and checksums at ' + res.version : 'build is already current at ' + res.version };
        } catch (err) {
          return { ok: false, changed: false, detail: err && err.message ? err.message : String(err) };
        }
      },
      refresh_checksums: () => {
        const scriptPath = path.join(root, 'slither-wraith.user.js');
        const metaPath = path.join(root, 'slither-wraith.meta.js');
        const sumsPath = path.join(root, 'SHA256SUMS.txt');
        if (!exists(scriptPath) || !exists(metaPath)) return { ok: false, changed: false, detail: 'built files are missing' };
        const sums = build.sumsOf(readLf(scriptPath), readLf(metaPath));
        const current = readLf(sumsPath);
        if (current === sums) return { ok: true, changed: false, detail: 'checksums are already current' };
        fs.writeFileSync(sumsPath, sums);
        return { ok: true, changed: true, detail: 'checksums refreshed' };
      },
      fix_line_endings: () => {
        const files = repoTextFiles(root);
        const fixed = [];
        for (const rel of files) {
          const file = path.join(root, rel);
          const text = readText(file);
          if (!text.includes('\r')) continue;
          fs.writeFileSync(file, text.replace(/\r\n/g, '\n').replace(/\r/g, '\n'));
          fixed.push(rel);
        }
        if (!fixed.length) return { ok: true, changed: false, detail: 'line endings are already LF' };
        const names = fixed.slice(0, 4).map(relName).join(', ') + (fixed.length > 4 ? ', ...' : '');
        return { ok: true, changed: true, detail: 'converted CRLF to LF in ' + fixed.length + ' file' + (fixed.length === 1 ? '' : 's') + ': ' + names };
      },
      fix_whitespace: () => {
        const files = repoTextFiles(root);
        const fixed = [];
        for (const rel of files) {
          const file = path.join(root, rel);
          const text = readText(file);
          if (!text) continue;
          const next = fixWhitespaceText(text);
          if (next === text) continue;
          fs.writeFileSync(file, next);
          fixed.push(rel);
        }
        if (!fixed.length) return { ok: true, changed: false, detail: 'whitespace is already clean' };
        const names = fixed.slice(0, 4).map(relName).join(', ') + (fixed.length > 4 ? ', ...' : '');
        return { ok: true, changed: true, detail: 'whitespace fixed in ' + fixed.length + ' file' + (fixed.length === 1 ? '' : 's') + ': ' + names };
      },
      fix_docs_links: () => {
        const res = scanDocLinks(root, null);
        const fixes = (res.broken || []).filter((b) => b && b.next);
        if (!fixes.length) return { ok: true, changed: false, detail: 'no doc links can be fixed automatically' };
        const byFile = {};
        for (const f of fixes) {
          if (!byFile[f.file]) byFile[f.file] = [];
          if (!byFile[f.file].some((x) => x.raw === f.raw)) byFile[f.file].push(f);
        }
        let fixedLinks = 0;
        let changedFiles = 0;
        for (const rel of Object.keys(byFile).sort()) {
          const file = path.join(root, rel);
          const before = readLf(file);
          let text = before;
          for (const f of byFile[rel]) {
            const from = '](' + f.raw + ')';
            const to = '](' + f.next + ')';
            if (!text.includes(from)) continue;
            text = text.split(from).join(to);
            fixedLinks += 1;
          }
          if (text !== before) {
            fs.writeFileSync(file, text);
            changedFiles += 1;
          }
        }
        if (!fixedLinks) return { ok: true, changed: false, detail: 'no doc links can be fixed automatically' };
        return { ok: true, changed: true, detail: 'fixed ' + fixedLinks + ' doc link' + (fixedLinks === 1 ? '' : 's') + ' in ' + changedFiles + ' file' + (changedFiles === 1 ? '' : 's') };
      },
      fix_tool_paths: () => {
        const res = scanToolPaths(root, null, readPkg(root));
        const fixes = (res.broken || []).filter((b) => b && b.next);
        if (!fixes.length) return { ok: true, changed: false, detail: 'no tool paths can be fixed automatically' };
        const byFile = {};
        for (const f of fixes) {
          if (!byFile[f.file]) byFile[f.file] = [];
          if (!byFile[f.file].some((x) => x.raw === f.raw)) byFile[f.file].push(f);
        }
        let fixedPaths = 0;
        let changedFiles = 0;
        for (const rel of Object.keys(byFile).sort()) {
          const file = path.join(root, rel);
          if (!exists(file)) continue;
          const before = readLf(file);
          let text = before;
          for (const f of byFile[rel]) {
            if (!text.includes(f.raw)) continue;
            text = text.split(f.raw).join(f.next);
            fixedPaths += 1;
          }
          if (text !== before) {
            fs.writeFileSync(file, text);
            changedFiles += 1;
          }
        }
        if (!fixedPaths) return { ok: true, changed: false, detail: 'no tool paths can be fixed automatically' };
        return { ok: true, changed: true, detail: 'fixed ' + fixedPaths + ' tool path' + (fixedPaths === 1 ? '' : 's') + ' in ' + changedFiles + ' file' + (changedFiles === 1 ? '' : 's') };
      },
      fix_changelog_entry: () => {
        const changelogPath = path.join(root, 'CHANGELOG.md');
        if (!exists(changelogPath)) return { ok: false, changed: false, detail: 'CHANGELOG.md is missing' };
        const pkg = readPkg(root);
        const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';
        if (!version) return { ok: false, changed: false, detail: 'package.json has no version' };
        const text = readLf(changelogPath);
        if (parseChangelogHead(text, version).ok) return { ok: true, changed: false, detail: 'CHANGELOG already starts with ' + version };
        const lines = text.split('\n');
        const today = todayStamp();
        const escaped = version.replace(/\./g, '\\.');
        const headingRe = new RegExp('^## ' + escaped + '(\\s|$)');
        let sectionAt = -1;
        for (let i = 0; i < lines.length; i += 1) {
          if (headingRe.test(lines[i])) { sectionAt = i; break; }
        }
        let out;
        let detail;
        if (sectionAt >= 0) {
          let end = lines.length;
          for (let i = sectionAt + 1; i < lines.length; i += 1) {
            if (/^## /.test(lines[i])) { end = i; break; }
          }
          const section = lines.slice(sectionAt, end);
          section[0] = '## ' + version + ' - ' + today;
          const rest = lines.slice(0, sectionAt).concat(lines.slice(end));
          const headerAt = rest.findIndex((l) => /^# /.test(l));
          out = headerAt >= 0 ? rest.slice(0, headerAt + 1).concat([''], section, rest.slice(headerAt + 1)) : section.concat([''], rest);
          detail = 'CHANGELOG moved the ' + version + ' entry to the top';
        } else {
          const entry = ['## ' + version + ' - ' + today, '', '- Version ' + version + '.', ''];
          const headerAt = lines.findIndex((l) => /^# /.test(l));
          out = headerAt >= 0 ? lines.slice(0, headerAt + 1).concat([''], entry, lines.slice(headerAt + 1)) : entry.concat(lines);
          detail = 'CHANGELOG added the ' + version + ' entry';
        }
        const fixed = out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\s*$/, '\n');
        fs.writeFileSync(changelogPath, fixed);
        return { ok: true, changed: true, detail: detail };
      },
      repair_memory: () => {
        const dir = path.dirname(memoryPath);
        fs.mkdirSync(dir, { recursive: true });
        let archived = '';
        if (exists(memoryPath)) {
          let parsed = null;
          let valid = false;
          try {
            parsed = JSON.parse(readLf(memoryPath));
            valid = core.validateMemory(parsed).ok;
          } catch (_) {
            valid = false;
          }
          if (valid) return { ok: true, changed: false, detail: 'memory is already valid' };
          archived = uniqueArchivePath(dir, archiveStamp(), 'memory.archive-');
          fs.copyFileSync(memoryPath, archived);
        }
        fs.writeFileSync(memoryPath, JSON.stringify(core.emptyMemory(), null, 2) + '\n');
        return { ok: true, changed: true, detail: archived ? 'memory archived to ' + path.basename(archived) + ' and reset' : 'memory started' };
      },
      prune_memory: () => {
        if (!exists(memoryPath)) return { ok: false, changed: false, detail: 'memory file is missing' };
        let parsed;
        try {
          parsed = JSON.parse(readLf(memoryPath));
        } catch (_) {
          return { ok: false, changed: false, detail: 'memory file is not valid JSON' };
        }
        if (!core.validateMemory(parsed).ok) return { ok: false, changed: false, detail: 'memory file is invalid' };
        const res = core.pruneMemory(parsed, clock());
        if (!res.changed) return { ok: true, changed: false, detail: res.detail };
        writeMemory(res.memory);
        return { ok: true, changed: true, detail: res.detail };
      },
      fix_ci_node: () => {
        const pkg = readPkg(root);
        const ci = readCiNode(root, pkg);
        if (ci.ok) return { ok: true, changed: false, detail: 'CI Node versions are already current' };
        const dir = path.join(root, '.github', 'workflows');
        if (!exists(dir)) return { ok: false, changed: false, detail: 'workflow folder is missing' };
        let changed = false;
        const notes = [];
        for (const name of fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort()) {
          const file = path.join(dir, name);
          const before = readLf(file);
          if (!before.includes('setup-node')) continue;
          const next = ensureNodeVersion(before, ci.need);
          if (next !== before) {
            fs.writeFileSync(file, next);
            changed = true;
            notes.push(name);
          }
        }
        if (!changed) return { ok: false, changed: false, detail: 'no workflow node-version line to update' };
        return { ok: true, changed: true, detail: 'CI Node version set to ' + ci.need + ' in ' + notes.join(', ') };
      },
      fix_workflow_timeouts: () => applyWorkflowTimeouts(root),
      fix_workflow_concurrency: () => {
        const checkPath = path.join(root, '.github', 'workflows', 'check.yml');
        if (!exists(checkPath)) return { ok: false, changed: false, detail: 'check.yml is missing' };
        const before = readLf(checkPath);
        const res = fixWorkflowConcurrencyText(before);
        if (!res.changed) return { ok: true, changed: false, detail: 'workflow concurrency is already current' };
        fs.writeFileSync(checkPath, res.text);
        return { ok: true, changed: true, detail: 'check.yml now cancels stale runs on the same ref' };
      },
      fix_gitignore: () => {
        const file = path.join(root, '.gitignore');
        const scan = scanGitignore(root, null);
        if (!scan.fixable) return { ok: false, changed: false, detail: scan.detail };
        const before = exists(file) ? readLf(file) : '';
        const res = fixGitignoreText(before, scan.missing);
        if (!res.changed) return { ok: true, changed: false, detail: '.gitignore already has the ignore patterns' };
        fs.writeFileSync(file, res.text);
        if (!before) return { ok: true, changed: true, detail: '.gitignore created with the ignore patterns' };
        return { ok: true, changed: true, detail: '.gitignore updated: added ' + scan.missing.join(', ') };
      },
      fix_package_scripts: () => {
        const pkgPath = path.join(root, 'package.json');
        if (!exists(pkgPath)) return { ok: false, changed: false, detail: 'package.json is missing' };
        let pkg;
        try { pkg = JSON.parse(readLf(pkgPath)); } catch (_) { pkg = null; }
        if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return { ok: false, changed: false, detail: 'package.json is not a JSON object' };
        if (!pkg.scripts || typeof pkg.scripts !== 'object' || Array.isArray(pkg.scripts)) pkg.scripts = {};
        const added = [];
        for (const name of Object.keys(STANDARD_SCRIPTS)) {
          if (typeof pkg.scripts[name] === 'string' && pkg.scripts[name].trim()) continue;
          pkg.scripts[name] = STANDARD_SCRIPTS[name];
          added.push(name);
        }
        if (!added.length) return { ok: true, changed: false, detail: 'package scripts are already complete' };
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
        return { ok: true, changed: true, detail: 'package.json scripts added: ' + added.join(', ') };
      },
      fix_package_meta: () => {
        const pkgPath = path.join(root, 'package.json');
        if (!exists(pkgPath)) return { ok: false, changed: false, detail: 'package.json is missing' };
        let pkg;
        try { pkg = JSON.parse(readLf(pkgPath)); } catch (_) { pkg = null; }
        if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return { ok: false, changed: false, detail: 'package.json is not a JSON object' };
        const notes = [];
        if (pkg.name !== PACKAGE_META.name) { pkg.name = PACKAGE_META.name; notes.push('name'); }
        if (pkg.license !== PACKAGE_META.license) { pkg.license = PACKAGE_META.license; notes.push('license'); }
        if (pkg.author !== PACKAGE_META.author) { pkg.author = PACKAGE_META.author; notes.push('author'); }
        if (!pkg.repository || typeof pkg.repository !== 'object' || Array.isArray(pkg.repository)) pkg.repository = {};
        if (pkg.repository.type !== PACKAGE_META.repositoryType) { pkg.repository.type = PACKAGE_META.repositoryType; notes.push('repository type'); }
        if (pkg.repository.url !== PACKAGE_META.repositoryUrl) { pkg.repository.url = PACKAGE_META.repositoryUrl; notes.push('repository url'); }
        if (!pkg.engines || typeof pkg.engines !== 'object' || Array.isArray(pkg.engines)) pkg.engines = {};
        if (pkg.engines.node !== PACKAGE_META.nodeEngine) { pkg.engines.node = PACKAGE_META.nodeEngine; notes.push('engines.node'); }
        if (pkg.private !== true) { pkg.private = true; notes.push('private'); }
        if (!notes.length) return { ok: true, changed: false, detail: 'package.json metadata is already current' };
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
        return { ok: true, changed: true, detail: 'package.json metadata updated: ' + notes.join(', ') };
      },
      fix_meta_urls: () => {
        const headerPath = path.join(root, 'src', '000-header.js');
        if (!exists(headerPath)) return { ok: false, changed: false, detail: 'src/000-header.js is missing' };
        const before = readLf(headerPath);
        const res = fixMetaUrlsText(before);
        if (!res.ok) return { ok: false, changed: false, detail: 'the userscript header block is missing' };
        if (res.text === before) return { ok: true, changed: false, detail: 'the update URLs are already current' };
        fs.writeFileSync(headerPath, res.text);
        return { ok: true, changed: true, detail: 'header updated: ' + res.notes.join(', ') };
      },
      fix_readme_truth: (candidate, actionOptions) => {
        const readmePath = path.join(root, 'README.md');
        if (!exists(readmePath)) return { ok: false, changed: false, detail: 'README.md is missing' };
        let pkg;
        try { pkg = JSON.parse(readText(path.join(root, 'package.json'))); } catch (_) { pkg = null; }
        const version = pkg && typeof pkg.version === 'string' ? pkg.version : '';
        if (!version) return { ok: false, changed: false, detail: 'package.json has no version' };
        let text = readLf(readmePath);
        const before = text;
        const notes = [];
        const nextBadge = text.replace(/Download-v\d+\.\d+\.\d+/g, 'Download-v' + version);
        if (nextBadge !== text) { text = nextBadge; notes.push('version badge'); }
        const nextCurrent = text.replace(/Current version: \*\*[^*]+\*\*/, 'Current version: **' + version + '**');
        if (nextCurrent !== text) { text = nextCurrent; notes.push('current version'); }
        if (!notes.length && !text.includes('Current version: **' + version + '**')) {
          text = text.replace(/^(# .*\n)/, '$1\nCurrent version: **' + version + '**\n');
          notes.push('current version');
        }
        const obs = actionOptions && actionOptions.observation;
        const total = obs && obs.tests ? Number(obs.tests.total) || 0 : 0;
        if (total > 0) {
          const nextCount = text.replace(/(# syntax, version sync and )\d+( unit tests)/, '$1' + total + '$2');
          if (nextCount !== text) { text = nextCount; notes.push('test count'); }
        }
        if (text === before) return { ok: true, changed: false, detail: 'README is already current' };
        fs.writeFileSync(readmePath, text);
        return { ok: true, changed: true, detail: 'README updated: ' + notes.join(', ') };
      },
      fix_source_layout: () => {
        const readmePath = path.join(root, 'README.md');
        if (!exists(readmePath)) return { ok: false, changed: false, detail: 'README.md is missing' };
        const res = applySourceLayout(root, readLf(readmePath));
        if (!res.changed) return { ok: true, changed: false, detail: res.detail };
        fs.writeFileSync(readmePath, res.text);
        return { ok: true, changed: true, detail: res.detail };
      },
      fix_agent_docs: () => {
        const readmePath = path.join(root, 'README.md');
        const panelPath = path.join(root, 'docs', 'PANEL.md');
        const securityPath = path.join(root, 'SECURITY.md');
        const notes = [];
        if (exists(readmePath)) {
          let text = readLf(readmePath);
          let readmeChanged = false;
          if (!text.includes('## Repo agent')) {
            text = text.replace(/\s*$/, '\n\n') + README_AGENT_SECTION;
            readmeChanged = true;
            notes.push('README Repo agent section');
          } else {
            const extra = README_AGENT_NOTES.filter((note) => !text.includes(note.token)).map((note) => note.text);
            if (extra.length) {
              text = text.replace(/\s*$/, '\n\n') + '### Agent notes\n\n' + extra.join('\n') + '\n';
              readmeChanged = true;
              notes.push('README agent notes');
            }
          }
          const layout = applySourceLayout(root, text);
          if (layout.changed) {
            text = layout.text;
            readmeChanged = true;
            notes.push('README source layout');
          }
          if (readmeChanged) fs.writeFileSync(readmePath, text);
        }
        if (exists(panelPath)) {
          const text = readLf(panelPath);
          const needLine = !text.includes('sob-agent');
          const needKey = !text.includes('sl.agent');
          const missing = PANEL_AGENT_NOTES.filter((note) => !text.includes(note.token));
          if (needLine || needKey || missing.length) {
            if (!text.includes('## repo agent line')) {
              fs.writeFileSync(panelPath, text.replace(/\s*$/, '\n\n') + PANEL_AGENT_SECTION);
              notes.push('PANEL agent line');
            } else {
              const extra = missing.map((note) => note.text);
              if (needLine) extra.push('- `.sob-agent` shows the agent line above the footer.');
              if (needKey) extra.push('- Memory key: `sl.agent`.');
              fs.writeFileSync(panelPath, text.replace(/\s*$/, '\n\n') + extra.join('\n') + '\n');
              notes.push('PANEL agent notes');
            }
          }
        }
        if (exists(securityPath)) {
          const text = readLf(securityPath);
          if (
            !text.includes('sl.agent') ||
            !text.includes('tools/agent-cli.mjs') ||
            !text.includes('secrets') ||
            (!text.includes('line_endings') && !text.includes('line endings')) ||
            !text.includes('source_layout') ||
            !text.includes('ci_pins') ||
            !text.includes('workflow_timeouts') ||
            !text.includes('script_syntax') ||
            !text.includes('low_bound') ||
            !text.includes('userscript_meta') ||
            !text.includes('workflow_safety') ||
            !text.includes('whitespace') ||
            !text.includes('hit_trend') ||
            !text.includes('docs_links') ||
            !text.includes('package_scripts') ||
            !text.includes('test_focus') ||
            !text.includes('checks_ms') ||
            !text.includes('left_ms') ||
            !text.includes('tool_paths') ||
            !text.includes('release_workflow') ||
            !text.includes('fix_docs_links') ||
            !text.includes('explore_scale') ||
            !text.includes('last_ok') ||
            !text.includes('last_fail') ||
            !text.includes('fix_tool_paths') ||
            !text.includes('changelog_format') ||
            !text.includes('check_workflow') ||
            !text.includes('exploreScaleFor') ||
            !text.includes('docs_research') ||
            !text.includes('chosen_margin') ||
            !text.includes('chosen_explore_scale') ||
            !text.includes('package_meta') ||
            !text.includes('fix_package_meta') ||
            !text.includes('research_notes') ||
            !text.includes('last_fail_detail') ||
            !text.includes('last_ok_detail') ||
            !text.includes('workflow_concurrency') ||
            !text.includes('fix_workflow_concurrency') ||
            !text.includes('momentumBonus') ||
            !text.includes('chosen_momentum') ||
            !text.includes('blocks') ||
            !text.includes('recoveries') ||
            !text.includes('gitignore') ||
            !text.includes('fix_gitignore') ||
            !text.includes('retryBonus') ||
            !text.includes('chosen_retry')
          ) {
            fs.writeFileSync(securityPath, text.replace(/\s*$/, '\n\n') + SECURITY_AGENT_LINE);
            notes.push('SECURITY agent note');
          }
        }
        if (!notes.length) return { ok: true, changed: false, detail: 'agent docs are already present' };
        return { ok: true, changed: true, detail: 'agent docs updated: ' + notes.join(', ') };
      },
      write_check_report: (candidate, actionOptions) => {
        const obs = actionOptions && actionOptions.observation;
        const failing = obs && Array.isArray(obs.checks) ? obs.checks.filter((c) => !c.ok) : [];
        if (!failing.length) return { ok: true, changed: false, detail: 'no failing checks' };
        const lines = ['# Check report', '', 'Version: ' + (obs.version || 'unknown'), '', '## Failing checks', ''];
        for (const c of failing) lines.push('- `' + c.name + '`: ' + c.detail);
        const errs = Array.isArray(obs.errors) ? obs.errors : [];
        if (errs.length) {
          lines.push('', '## Recent errors', '');
          for (const e of errs) lines.push('- ' + e);
        }
        lines.push('');
        const content = lines.join('\n');
        const current = readLf(reportPath);
        if (current === content) return { ok: true, changed: false, detail: 'check report is already current' };
        fs.mkdirSync(path.dirname(reportPath), { recursive: true });
        fs.writeFileSync(reportPath, content);
        return { ok: true, changed: true, detail: 'check report written for ' + failing.length + ' failing check' + (failing.length === 1 ? '' : 's') };
      },
    };
  }

  const agent = core.createAgent({
    now: clock,
    readMemory,
    writeMemory,
    observe,
    rules: ruleList(),
    actions: actionList(),
  });

  return Object.assign({ agent, root, memoryPath }, agent);
}

function archiveMemory(root) {
  const dir = path.join(root, '.agent');
  const memoryPath = path.join(dir, 'memory.json');
  fs.mkdirSync(dir, { recursive: true });
  let archived = '';
  if (exists(memoryPath)) {
    archived = uniqueArchivePath(dir, archiveStamp(), 'memory.archive-');
    fs.copyFileSync(memoryPath, archived);
  }
  fs.writeFileSync(memoryPath, JSON.stringify(core.emptyMemory(), null, 2) + '\n');
  return { archived: archived ? path.relative(root, archived).split(path.sep).join('/') : '', memory: core.emptyMemory() };
}

function formatLeft(ms) {
  const mins = Math.ceil(Math.max(0, ms) / 60000);
  if (mins >= 60) return Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm';
  return mins + 'm';
}

function shortStamp(ts) {
  const s = String(ts || '');
  return s.length >= 16 ? s.slice(0, 16).replace('T', ' ') : s;
}

function printStatus(summary) {
  const pct = summary.tries > 0 ? Math.round((summary.wins / summary.tries) * 100) : 0;
  console.log('agent: hit rate ' + pct + '% (' + summary.wins + '/' + summary.tries + ') \u00b7 ' + summary.blocked.length + ' blocked');
  const kinds = Object.keys(summary.per_kind || {});
  if (!kinds.length) console.log('kinds: none yet');
  else {
    console.log('kinds:');
    for (const kind of kinds) {
      const s = summary.per_kind[kind];
      console.log('  ' + kind + ': ' + s.wins + '/' + s.tries + ' wins, rate ' + Math.round(s.rate * 100) + '%'
        + (s.recent_rate != null ? ', recent ' + Math.round(s.recent_rate * 100) + '%' : '')
        + (s.confidence != null ? ', confidence ' + Math.round(s.confidence * 100) + '% (' + (s.confidence_label || 'low') + ')' : '')
        + (s.streak ? ', streak ' + s.streak : '')
        + (s.time_rate != null ? ', time ' + Math.round(s.time_rate * 100) + '%' : '')
        + (s.low_bound != null ? ', low ' + Math.round(s.low_bound * 100) + '%' : '')
        + (s.win_streak ? ', win streak ' + s.win_streak : '')
        + (s.last_ok ? ', last ok ' + shortStamp(s.last_ok) + (s.last_ok_detail ? ' (' + s.last_ok_detail + ')' : '') : '')
        + (s.last_fail ? ', last fail ' + shortStamp(s.last_fail) + (s.last_fail_detail ? ' (' + s.last_fail_detail + ')' : '') : '')
        + (s.explore_scale != null ? ', explore ' + Math.round(s.explore_scale * 100) + '%' : '')
        + (s.momentum ? ', momentum +' + Math.round(s.momentum * 100) + '%' : '')
        + (s.retry ? ', retry +' + Math.round(s.retry * 100) + '%' : '')
        + (s.blocks ? ', blocks ' + s.blocks : '')
        + (s.recoveries ? ', recoveries ' + s.recoveries : ''));
      const ctxNames = Object.keys(s.contexts || {});
      for (const ctx of ctxNames) {
        const c = s.contexts[ctx];
        console.log('    context ' + ctx + ': ' + c.wins + '/' + c.tries + ' wins, rate ' + Math.round(c.rate * 100) + '%'
          + (c.recent_rate != null ? ', recent ' + Math.round(c.recent_rate * 100) + '%' : '')
          + (c.confidence != null ? ', confidence ' + Math.round(c.confidence * 100) + '% (' + (c.confidence_label || 'low') + ')' : '')
          + (c.streak ? ', streak ' + c.streak : '')
          + (c.time_rate != null ? ', time ' + Math.round(c.time_rate * 100) + '%' : '')
          + (c.low_bound != null ? ', low ' + Math.round(c.low_bound * 100) + '%' : '')
          + (c.win_streak ? ', win streak ' + c.win_streak : '')
          + (c.last_ok ? ', last ok ' + shortStamp(c.last_ok) + (c.last_ok_detail ? ' (' + c.last_ok_detail + ')' : '') : '')
          + (c.last_fail ? ', last fail ' + shortStamp(c.last_fail) + (c.last_fail_detail ? ' (' + c.last_fail_detail + ')' : '') : '')
          + (c.explore_scale != null ? ', explore ' + Math.round(c.explore_scale * 100) + '%' : '')
          + (c.momentum ? ', momentum +' + Math.round(c.momentum * 100) + '%' : '')
          + (c.retry ? ', retry +' + Math.round(c.retry * 100) + '%' : '')
          + (c.blocks ? ', blocks ' + c.blocks : '')
          + (c.recoveries ? ', recoveries ' + c.recoveries : ''));
      }
    }
    if (summary.confidence != null) {
      console.log('confidence: ' + Math.round(summary.confidence * 100) + '% (' + (summary.confidence_label || 'low') + ')'
        + (summary.low_bound != null ? ' \u00b7 low bound ' + Math.round(summary.low_bound * 100) + '%' : ''));
    }
    if (summary.recent_tries > 0) {
      console.log('recent: ' + Math.round(summary.recent_hit_rate * 100) + '% hit (last ' + summary.recent_tries + ') \u00b7 trend ' + (summary.hit_trend || 'flat'));
    }
    if (summary.explore_scale != null) {
      console.log('explore: ' + Math.round(summary.explore_scale * 100) + '% bonus scale');
    }
  }
  if (summary.last) {
    const h = summary.last;
    console.log('last: ' + h.ts + ' ' + h.kind + ' (' + h.context + ') ' + (h.ok ? 'ok' : 'failed') + ' \u00b7 ' + h.detail);
  } else {
    console.log('last: none yet');
  }
  if (summary.last_observation) {
    const o = summary.last_observation;
    console.log('observation: ' + o.ts + ' version ' + (o.version || '?') + ' \u00b7 ' + o.checks_ok + ' checks ok'
      + (o.checks_failed ? ', ' + o.checks_failed + ' failed (' + (o.failing || []).join(', ') + ')' : '')
      + (o.chosen ? ' \u00b7 ' + o.chosen : ' \u00b7 nothing chosen')
      + (o.ms != null ? ' \u00b7 ' + o.ms + ' ms' : '')
      + (o.tests_ms != null ? ' (tests ' + o.tests_ms + ' ms)' : '')
      + (o.checks_ms != null ? ' \u00b7 checks ' + o.checks_ms + ' ms' : ''));
  }
  if (summary.ci_cache && summary.ci_cache.last) {
    const ci = summary.ci_cache;
    console.log('ci: ' + ci.last.status + ' (' + ci.last.conclusion + ') ' + (ci.last.workflow || 'workflow') + ' at ' + ci.at);
  }
  if (summary.blocked && summary.blocked.length) {
    console.log('blocked:');
    for (const b of summary.blocked) {
      const left = b.left_ms == null ? '' : (b.left_ms > 0 ? ' (in ' + formatLeft(b.left_ms) + ')' : ' (ready)');
      console.log('  ' + b.kind + ' (' + b.context + ') failed ' + b.failures + ' times since ' + b.since + (b.detail ? ' \u00b7 ' + b.detail : '') + (b.until ? ' until ' + b.until : '') + left);
    }
  }
}

function usage() {
  return [
    'usage: node tools/agent-cli.mjs <command> [options]',
    '',
    'commands:',
    '  run [--dry-run] [--json]   one cycle: observe, decide, act, learn',
    '  status [--json]            memory summary: hit rate, per-kind stats, blocked, last result',
    '  reset-memory [--json]      archive memory and start fresh',
    '',
    'options:',
    '  --root <dir>               run against another checkout (tests)',
    '  --no-tests                 skip the unit test run in observe',
    '  --offline                  skip the gh CI lookup',
  ].join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const args = [];
  let rootArg = '';
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--root') {
      rootArg = argv[i + 1] || '';
      i += 1;
    } else if (a.startsWith('--root=')) {
      rootArg = a.slice('--root='.length);
    } else {
      args.push(a);
    }
  }
  const command = args[0] || 'help';
  const json = args.includes('--json');
  const dryRun = args.includes('--dry-run');
  const skipTests = args.includes('--no-tests');
  const skipCi = args.includes('--offline');
  const root = rootArg ? path.resolve(process.cwd(), rootArg) : REPO_ROOT;
  if (!exists(root)) {
    console.error('agent: root not found: ' + root);
    process.exit(1);
  }

  if (command === 'help' || command === '--help' || command === '-h') {
    console.log(usage());
    return;
  }
  if (command === 'reset-memory') {
    const res = archiveMemory(root);
    if (json) console.log(JSON.stringify(res, null, 2));
    else console.log(res.archived ? 'agent: memory archived to ' + res.archived + ' and reset' : 'agent: memory reset');
    return;
  }
  if (command === 'status') {
    const node = createNodeAgent(root, { skipTests, skipCi });
    const summary = node.status();
    if (json) console.log(JSON.stringify(summary, null, 2));
    else printStatus(summary);
    return;
  }
  if (command === 'run') {
    const node = createNodeAgent(root, { skipTests, skipCi });
    const report = node.run_cycle({ dryRun, skipTests, skipCi });
    if (json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(report.report_line);
      if (report.dry_run) {
        console.log('dry run: no files changed' + (report.chosen ? ' \u00b7 would run ' + report.chosen.kind + ' (' + report.chosen.context + ')' : ' \u00b7 nothing to do'));
      } else if (report.result) {
        console.log('result: ' + (report.result.ok ? 'ok' : 'failed') + ' \u00b7 ' + (report.result.changed ? 'changed' : 'no change') + ' \u00b7 ' + report.result.detail);
      } else {
        console.log('result: nothing to do');
      }
    }
    return;
  }
  console.error('agent: unknown command ' + command);
  console.error(usage());
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === CLI_PATH) {
  main();
}
