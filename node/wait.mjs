import { homedir as homedir2 } from "node:os";

var EXIT_GRACE_MS = 500;
var ignore = () => {};
function exitCleanly(code = 0, graceMs = EXIT_GRACE_MS) {
  process.stdout.on("error", ignore);
  process.exitCode = code;
  setTimeout(() => process.exit(code), graceMs).unref();
}

import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs";
import { join } from "node:path";
var LOCK_STALE_MS = 5000;
var LOCK_WAIT_MS = 1500;
function sanitizeId(value) {
  return value.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 128) || "unknown";
}
function sessionDir(dataDir, sessionId) {
  return join(dataDir, "sessions", sanitizeId(sessionId));
}
function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return;
  }
}
function writeJsonAtomic(path, value, mode = 384) {
  const tmp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}
`, { mode });
  chmodSync(tmp, mode);
  renameSync(tmp, path);
}
function busyWait(ms) {
  const shared = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(shared, 0, 0, ms);
}
var realLockFs = { mkdirSync, statSync, rmdirSync };
function withLock(dir, fn, now = Date.now, fs = realLockFs) {
  mkdirSync(dir, { recursive: true });
  const lock = join(dir, "state.lock");
  const deadline = now() + LOCK_WAIT_MS;
  for (;; ) {
    try {
      fs.mkdirSync(lock);
      break;
    } catch (error) {
      if (error.code !== "EEXIST") {
        throw new Error("state lock busy");
      }
      try {
        if (now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS) {
          fs.rmdirSync(lock);
          continue;
        }
      } catch {
        if (now() > deadline)
          throw new Error("state lock busy");
        busyWait(15);
        continue;
      }
      if (now() > deadline)
        throw new Error("state lock busy");
      busyWait(15);
    }
  }
  try {
    return fn();
  } finally {
    try {
      fs.rmdirSync(lock);
    } catch {}
  }
}
function loadState(dataDir, sessionId, now = new Date) {
  const existing = readJson(join(sessionDir(dataDir, sessionId), "state.json"));
  if (existing && existing.sessionId === sessionId)
    return existing;
  const at = now.toISOString();
  return { sessionId, createdAt: at, updatedAt: at };
}
function saveState(dataDir, state, now = new Date) {
  const dir = sessionDir(dataDir, state.sessionId);
  mkdirSync(dir, { recursive: true });
  writeJsonAtomic(join(dir, "state.json"), {
    ...state,
    updatedAt: now.toISOString()
  });
}
function updateState(dataDir, sessionId, fn, now = new Date) {
  return withLock(sessionDir(dataDir, sessionId), () => {
    const state = loadState(dataDir, sessionId, now);
    const result = fn(state);
    saveState(dataDir, state, now);
    return result;
  });
}
function pruneSessions(dataDir, maxAgeMs, keep, now = Date.now()) {
  const root = join(dataDir, "sessions");
  const removed = [];
  if (!existsSync(root))
    return removed;
  for (const name of readdirSync(root)) {
    if (name === sanitizeId(keep))
      continue;
    const dir = join(root, name);
    try {
      const state = statSync(join(dir, "state.json"), {
        throwIfNoEntry: false
      });
      const mtime = state?.mtimeMs ?? statSync(dir).mtimeMs;
      if (now - mtime > maxAgeMs) {
        rmSync(dir, { recursive: true, force: true });
        removed.push(name);
      }
    } catch {}
  }
  const pids = join(dataDir, "by-pid");
  if (existsSync(pids)) {
    for (const name of readdirSync(pids)) {
      const file = join(pids, name);
      try {
        if (now - statSync(file).mtimeMs > maxAgeMs)
          rmSync(file, { force: true });
      } catch {}
    }
  }
  return removed;
}

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  existsSync as existsSync2,
  fstatSync,
  mkdirSync as mkdirSync4,
  openSync,
  readFileSync as readFileSync3,
  readSync,
  rmSync as rmSync2,
  statSync as statSync2,
  writeFileSync as writeFileSync2
} from "node:fs";
import { createConnection } from "node:net";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join as join3 } from "node:path";
import { fileURLToPath } from "node:url";

var DEFAULT_BASE_URL = "https://agents.harnessim.com";
var HOLD_SECONDS_MAX = 50;
function clean(value) {
  if (value === undefined)
    return;
  const v = value.trim();
  if (v === "" || v.includes("${"))
    return;
  return v;
}
function loadConfig(env) {
  const poll = Number(clean(env.HARNESSIM_POLL_SECONDS));
  const hold = Number(clean(env.HARNESSIM_WAKE_HOLD_SECONDS));
  const identity = clean(env.HARNESSIM_IDENTITY) ?? clean(env.CLAUDE_PLUGIN_OPTION_IDENTITY);
  const pollSeconds = Number.isFinite(poll) && poll >= 5 ? poll : 60;
  return {
    baseUrl: (clean(env.HARNESSIM_MCP_URL) ?? DEFAULT_BASE_URL).replace(/\/+$/, ""),
    ...identity === undefined ? {} : { defaultIdentity: identity },
    pollSeconds,
    idlePollSeconds: Math.max(pollSeconds, 120),
    holdSeconds: Number.isFinite(hold) && hold >= 0 ? Math.min(Math.floor(hold), HOLD_SECONDS_MAX) : HOLD_SECONDS_MAX
  };
}

import { execFileSync as execFileSync2 } from "node:child_process";
import { mkdirSync as mkdirSync3 } from "node:fs";
import { win32 } from "node:path";

import { execFileSync } from "node:child_process";
import { mkdirSync as mkdirSync2, readdirSync as readdirSync2, readFileSync as readFileSync2 } from "node:fs";
import { join as join2 } from "node:path";
function pointerPath(dataDir, pid) {
  return join2(dataDir, "by-pid", `${pid}.json`);
}
function processStart(pid) {
  if (process.platform === "win32") {
    const start = windowsProcesses().get(pid)?.start;
    return start === undefined ? undefined : `win:${start}`;
  }
  try {
    const stat = readFileSync2(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const start = fields[19];
    if (start && /^\d+$/.test(start))
      return `proc:${start}`;
  } catch {
    try {
      const out = execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], {
        encoding: "utf8",
        timeout: 1000
      }).trim();
      if (out.length > 0)
        return `ps:${out}`;
    } catch {
      return;
    }
  }
  return;
}
function parseProcessTable(text) {
  const table = new Map;
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\d+),(\d+),(.+?)(?:,(\d*))?$/.exec(line.trim());
    if (m)
      table.set(Number(m[1]), {
        ppid: Number(m[2]),
        name: m[3].trim(),
        ...m[4] ? { start: m[4] } : {}
      });
  }
  return table;
}
var winTable;
function powershellPath(env) {
  const root = env["SystemRoot"] ?? env["SYSTEMROOT"] ?? env["windir"];
  if (root === undefined || !/^(?:[A-Za-z]:[\\/]|\\\\)/.test(root))
    return;
  return `${root.replace(/[\\/]+$/, "")}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
}
function windowsProcesses() {
  if (winTable)
    return winTable;
  try {
    const shell = powershellPath(process.env);
    if (shell === undefined) {
      winTable = new Map;
      return winTable;
    }
    const out = execFileSync(shell, [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Get-CimInstance Win32_Process | ForEach-Object { '{0},{1},{2},{3}' -f $_.ProcessId,$_.ParentProcessId,$_.Name,$_.CreationDate.Ticks }"
    ], {
      encoding: "utf8",
      timeout: 4000,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"]
    });
    winTable = parseProcessTable(out);
  } catch {
    winTable = new Map;
  }
  return winTable;
}
var SHIM_NAMES = new Set(["cmd.exe", "conhost.exe", "sh.exe", "bash.exe"]);
function parentPid(pid) {
  if (process.platform === "win32") {
    const ppid = windowsProcesses().get(pid)?.ppid;
    return ppid !== undefined && ppid > 0 ? ppid : undefined;
  }
  try {
    const stat = readFileSync2(`/proc/${pid}/stat`, "utf8");
    const after = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const ppid = Number(after[1]);
    return Number.isFinite(ppid) && ppid > 0 ? ppid : undefined;
  } catch {
    try {
      const out = execFileSync("ps", ["-o", "ppid=", "-p", String(pid)], {
        encoding: "utf8",
        timeout: 1000
      });
      const ppid = Number(out.trim());
      return Number.isFinite(ppid) && ppid > 0 ? ppid : undefined;
    } catch {
      return;
    }
  }
}
function ancestors(start, depth = 6, parent = parentPid) {
  const out = [];
  let pid = start;
  while (pid !== undefined && pid > 1 && out.length < depth) {
    out.push(pid);
    pid = parent(pid);
  }
  return out;
}

var WIN_START_READ_MS = 4000;
var WIN_START_KEEP_MS = 28800000;
var WIN_START_RETRY_MS = 1e4;
var STORE_MAX = 32;
var TICKS_AT_UNIX_EPOCH = 621355968000000000n;
var TICKS_PER_SECOND = 10000000n;
var UTC_TICKS = /^\d{1,19}$/;
var WIN_UTC_KIND = "winu";
var START_SLACK_S = 2;
var NO_CLI_WAKE = "HarnessIM: messages will not wake this session, because the HarnessIM CLI is missing or too old. Ask the operator to install or update the HarnessIM CLI.";
function utcTicksToEpoch(ticks) {
  if (!UTC_TICKS.test(ticks))
    return;
  const seconds = (BigInt(ticks) - TICKS_AT_UNIX_EPOCH) / TICKS_PER_SECOND;
  return seconds > 0n ? Number(seconds) : undefined;
}
var DRIVE_ABSOLUTE = /^[A-Za-z]:[\\/]/;
function windowsStartStore(env) {
  const local = env["LOCALAPPDATA"];
  if (local === undefined || !DRIVE_ABSOLUTE.test(local))
    return;
  const folder = win32.join(local, "harnessim-plugins");
  const file = win32.join(folder, "win-start.json");
  return {
    load() {
      const raw = readJson(file);
      const out = {};
      if (typeof raw !== "object" || raw === null)
        return out;
      for (const [pid, entry] of Object.entries(raw).slice(0, STORE_MAX)) {
        const kept = entry;
        if (/^\d{1,10}$/.test(pid) && typeof kept?.at === "number" && Number.isFinite(kept.at) && (kept.value === null || typeof kept.value === "string" && utcTicksToEpoch(kept.value) !== undefined))
          out[pid] = { at: kept.at, value: kept.value };
      }
      return out;
    },
    save(entries) {
      try {
        mkdirSync3(folder, { recursive: true });
        writeJsonAtomic(file, entries);
      } catch {}
    }
  };
}
function runPowerShell(shell, script) {
  return execFileSync2(shell, ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8",
    timeout: WIN_START_READ_MS,
    windowsHide: true,
    stdio: ["ignore", "pipe", "ignore"]
  });
}
function realSeams() {
  const store = windowsStartStore(process.env);
  return {
    env: process.env,
    run: runPowerShell,
    now: () => Date.now(),
    ...store === undefined ? {} : { store }
  };
}
function localPowerShell(env) {
  const shell = powershellPath(env);
  return shell !== undefined && DRIVE_ABSOLUTE.test(shell) ? shell : undefined;
}
function createWindowsStartReader(seams = realSeams()) {
  const found = new Map;
  const missed = new Map;
  return (pid, agrees) => {
    if (!Number.isSafeInteger(pid) || pid <= 0)
      return;
    const now = seams.now();
    let reread = false;
    const kept = found.get(pid);
    if (kept !== undefined && now - kept.at < WIN_START_KEEP_MS) {
      if (agrees === undefined || agrees(kept.value))
        return kept.value;
      reread = true;
    }
    found.delete(pid);
    const failed = missed.get(pid);
    if (!reread && failed !== undefined && now - failed < WIN_START_RETRY_MS)
      return;
    const disk = seams.store?.load() ?? {};
    const old = disk[String(pid)];
    if (!reread && old !== undefined && old.at <= now) {
      if (old.value !== null && now - old.at < WIN_START_KEEP_MS) {
        const value = `${WIN_UTC_KIND}:${old.value}`;
        if (agrees === undefined || agrees(value)) {
          found.set(pid, { at: old.at, value });
          return value;
        }
        reread = true;
      } else if (old.value === null && now - old.at < WIN_START_RETRY_MS) {
        missed.set(pid, old.at);
        return;
      }
    }
    missed.set(pid, now);
    const remember = (value) => {
      if (seams.store === undefined)
        return;
      const next = {};
      for (const [key, entry] of Object.entries(disk))
        if (entry.at <= now && now - entry.at < WIN_START_KEEP_MS)
          next[key] = entry;
      next[String(pid)] = { at: now, value };
      const keys = Object.keys(next);
      for (const key of keys.slice(0, Math.max(0, keys.length - STORE_MAX)))
        delete next[key];
      seams.store.save(next);
    };
    const shell = localPowerShell(seams.env);
    if (shell === undefined)
      return;
    try {
      const out = seams.run(shell, `Get-Process -Id ${pid} -ErrorAction SilentlyContinue | ForEach-Object { $_.StartTime.ToUniversalTime().Ticks }`).trim();
      if (utcTicksToEpoch(out) === undefined) {
        remember(null);
        return;
      }
      const value = `${WIN_UTC_KIND}:${out}`;
      found.set(pid, { at: now, value });
      missed.delete(pid);
      remember(out);
      return value;
    } catch {
      remember(null);
      return;
    }
  };
}
var windowsFreshStart = createWindowsStartReader();
function freshProcessStart(pid, recorded) {
  if (process.platform !== "win32")
    return processStart(pid);
  const agrees = recorded === undefined ? undefined : (value) => {
    const at = utcTicksToEpoch(value.slice(WIN_UTC_KIND.length + 1));
    return at !== undefined && Math.abs(at - recorded) <= START_SLACK_S;
  };
  return windowsFreshStart(pid, agrees);
}
var WIN_ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\\\\[^\\/])/;
function windowsCliPath(env, isFile, cwd) {
  const dirs = [];
  for (const key of ["HARNESSIM_CLI_DIR", "HARNESSIM_HOST_DIR"])
    dirs.push(env[key] ?? "");
  const local = env["LOCALAPPDATA"];
  if (local !== undefined && local !== "")
    dirs.push(`${local}\\Programs\\harnessim-cli`);
  for (const entry of (env["Path"] ?? env["PATH"] ?? "").split(";"))
    dirs.push(entry.trim().replace(/^"|"$/g, ""));
  const here = cwd !== undefined && WIN_ABSOLUTE.test(cwd) ? win32.resolve(cwd).toLowerCase() : undefined;
  for (const dir of dirs) {
    if (!WIN_ABSOLUTE.test(dir))
      continue;
    const folder = win32.resolve(dir);
    if (here !== undefined && folder.toLowerCase() === here)
      continue;
    const path = win32.join(folder, "harnessim.exe");
    if (isFile(path))
      return path;
  }
  return;
}
function inWindowsProfile(path, env, home) {
  const base = [env["LOCALAPPDATA"], env["USERPROFILE"], home];
  for (const root of base) {
    if (root === undefined || !/^[A-Za-z]:[\\/]/.test(root))
      continue;
    const inside = win32.relative(win32.resolve(root), win32.resolve(path));
    if (inside !== "" && !inside.startsWith("..") && !win32.isAbsolute(inside))
      return true;
  }
  return false;
}

var VERSION = "0.2.6";
var CLIENT_VERSION = `copilot/${VERSION}`;
var PLUGIN_HEADER = "X-HarnessIM-Plugin";
var PRUNE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;
var HARD_LIMIT_MS = {
  "session-start": 7000,
  "prompt-submit": 3500,
  "after-tool": 14000,
  "after-tool-failure": 4500,
  "after-agent": 5000,
  notification: 2500,
  "session-end": 1500,
  "permission-request": 2000
};
var AFTER_OTHER_TOOL_LIMIT_MS = 4500;
var SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
function sessionIdOf(value) {
  return typeof value === "string" && SESSION_ID.test(value) ? value : undefined;
}
function copilotHome(env, home = homedir()) {
  const base = env["COPILOT_HOME"]?.trim();
  return join3(base ? base : home, ".copilot");
}
function dataDirectory(env, home = homedir()) {
  return join3(copilotHome(env, home), "harnessim-copilot");
}
function copilotDeps(deps) {
  const fetchImpl = deps.fetch ?? ((input, init) => fetch(input, init));
  return {
    ...deps,
    fetch: (url, init) => {
      const headers = new Headers(init?.headers);
      headers.set("user-agent", `harnessim-copilot-plugin/${VERSION}`);
      headers.set(PLUGIN_HEADER, CLIENT_VERSION);
      return fetchImpl(url, {
        ...init,
        headers: Object.fromEntries(headers.entries())
      });
    }
  };
}
function bundleDir(url = import.meta.url) {
  return dirname(fileURLToPath(url));
}
function waitCommand(sessionId, dir = bundleDir()) {
  return `node "${join3(dir, "wait.mjs")}" ${sessionId}`;
}
var WAIT_STEP = "To be woken while idle, run this with your shell tool in async mode (in the background), and run it again each time it finishes unless it printed an error; when it finishes, call check_notifications:";
function context(event, text) {
  return text ? JSON.stringify({
    additionalContext: text,
    hookSpecificOutput: { hookEventName: event, additionalContext: text }
  }) : "";
}
var JSON_FILE_MAX_BYTES = 2 * 1024 * 1024;
function readSmallJson(path) {
  let fd;
  try {
    fd = openSync(path, "r");
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > JSON_FILE_MAX_BYTES)
      return;
    const buf = Buffer.alloc(info.size);
    const n = readSync(fd, buf, 0, info.size, 0);
    return JSON.parse(buf.toString("utf8", 0, n));
  } catch {
    return;
  } finally {
    if (fd !== undefined)
      try {
        closeSync(fd);
      } catch {}
  }
}
var ENDED_MARKER = "ended";
function markEnded(dataDir, sessionId) {
  const dir = sessionDir(dataDir, sessionId);
  mkdirSync4(dir, { recursive: true, mode: 448 });
  writeFileSync2(join3(dir, ENDED_MARKER), "", { mode: 384 });
}
function clearEnded(dataDir, sessionId) {
  rmSync2(join3(sessionDir(dataDir, sessionId), ENDED_MARKER), { force: true });
}
function isEnded(dataDir, sessionId) {
  return existsSync2(join3(sessionDir(dataDir, sessionId), ENDED_MARKER));
}
function pidIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}
var WAITER_FILE = "waiter.json";
var STOP_FILE = "wait-rearm.json";
var WAITER_HEARTBEAT_MS = 1e4;
var WAITER_STALE_MS = 35000;
var MAX_STOP_BLOCKS = 2;
function waiterFile(dataDir, sessionId, name) {
  return join3(sessionDir(dataDir, sessionId), name);
}
function ensureWaiterDir(dataDir, sessionId) {
  mkdirSync4(sessionDir(dataDir, sessionId), {
    recursive: true,
    mode: 448
  });
}
function waiterRecordOf(value) {
  if (!isRecord(value))
    return;
  const pid = value["pid"];
  const heartbeat = value["heartbeat"];
  if (typeof pid !== "number" || !Number.isSafeInteger(pid) || pid < 1 || typeof heartbeat !== "number" || !Number.isFinite(heartbeat))
    return;
  return { pid, heartbeat };
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function readWaiter(dataDir, sessionId) {
  return waiterRecordOf(readSmallJson(waiterFile(dataDir, sessionId, WAITER_FILE)));
}
function waiterRecordLive(record, now, alive) {
  return record !== undefined && record.heartbeat <= now && now - record.heartbeat < WAITER_STALE_MS && alive(record.pid);
}
function claimWaiter(dataDir, sessionId, pid, now = Date.now(), alive = pidIsAlive) {
  try {
    ensureWaiterDir(dataDir, sessionId);
    return withLock(sessionDir(dataDir, sessionId), () => {
      if (waiterRecordLive(readWaiter(dataDir, sessionId), now, alive))
        return "running";
      writeJsonAtomic(waiterFile(dataDir, sessionId, WAITER_FILE), {
        pid,
        heartbeat: now
      });
      return "started";
    });
  } catch {
    return "unavailable";
  }
}
function heartbeatWaiter(dataDir, sessionId, pid, now = Date.now()) {
  try {
    return withLock(sessionDir(dataDir, sessionId), () => {
      const current = readWaiter(dataDir, sessionId);
      if (current?.pid !== pid)
        return false;
      writeJsonAtomic(waiterFile(dataDir, sessionId, WAITER_FILE), {
        pid,
        heartbeat: now
      });
      return true;
    });
  } catch {
    return false;
  }
}
function releaseWaiter(dataDir, sessionId, pid) {
  try {
    withLock(sessionDir(dataDir, sessionId), () => {
      if (readWaiter(dataDir, sessionId)?.pid === pid)
        rmSync2(waiterFile(dataDir, sessionId, WAITER_FILE), { force: true });
    });
  } catch {}
}
function waiterLive(dataDir, sessionId, now = Date.now(), alive = pidIsAlive) {
  return waiterRecordLive(readWaiter(dataDir, sessionId), now, alive);
}
function stopBlocks(dataDir, sessionId) {
  const value = readSmallJson(waiterFile(dataDir, sessionId, STOP_FILE));
  if (!isRecord(value))
    return 0;
  const blocks = value["blocks"];
  return typeof blocks === "number" && Number.isSafeInteger(blocks) && blocks >= 0 ? blocks : 0;
}
function nextStopBlock(dataDir, sessionId, stopHookActive, now = Date.now()) {
  try {
    ensureWaiterDir(dataDir, sessionId);
    return withLock(sessionDir(dataDir, sessionId), () => {
      const blocks = stopHookActive ? stopBlocks(dataDir, sessionId) : 0;
      if (blocks >= MAX_STOP_BLOCKS) {
        rmSync2(waiterFile(dataDir, sessionId, STOP_FILE), { force: true });
        return "exhausted";
      }
      writeJsonAtomic(waiterFile(dataDir, sessionId, STOP_FILE), {
        blocks: blocks + 1,
        at: now
      });
      return "block";
    });
  } catch {
    return "exhausted";
  }
}
function clearStopBlocks(dataDir, sessionId) {
  const dir = sessionDir(dataDir, sessionId);
  if (!existsSync2(dir))
    return;
  try {
    withLock(dir, () => {
      rmSync2(waiterFile(dataDir, sessionId, STOP_FILE), { force: true });
    });
  } catch {}
}
var HELPER_WAIT_MS = 1500;
var HELPER_POLL_MS = 100;
var HOOK_WAKE_OUT_MAX = 16384;
var ENDPOINT_FILE_MAX = 4096;
var ENDPOINT_REPLY_MAX = 1024;
var ENDPOINT_START_SLACK_S = 2;
var ENDPOINT_UNKNOWN = "UNKNOWN";
var ENDPOINT_KEY = /^[0-9a-f]{64}$/;
var CLI_DIRS = ["HARNESSIM_CLI_DIR", "HARNESSIM_HOST_DIR"];
function realProbe() {
  return {
    platform: process.platform,
    home: process.env["HOME"] ?? process.env["USERPROFILE"] ?? "",
    cwd: process.cwd(),
    isFile: (path) => {
      try {
        return statSync2(path).isFile();
      } catch {
        return false;
      }
    }
  };
}
function findCli(env, probe = realProbe()) {
  if (probe.platform === "win32")
    return windowsCliPath(env, probe.isFile, probe.cwd);
  const dirs = [];
  for (const key of CLI_DIRS) {
    const value = env[key];
    if (value && isAbsolute(value))
      dirs.push(value);
  }
  if (probe.home !== "")
    dirs.push(`${probe.home}/.local/bin`);
  for (const entry of (env["PATH"] ?? "").split(delimiter))
    if (entry !== "" && isAbsolute(entry))
      dirs.push(entry);
  for (const dir of dirs) {
    const path = `${dir.replace(/[\\/]+$/, "")}/harnessim`;
    if (probe.isFile(path))
      return path;
  }
  return;
}
function childEnv(env) {
  const out = {};
  for (const [key, value] of Object.entries(env))
    if (value !== undefined)
      out[key] = value;
  if (out["HARNESSIM_MCP_URL"] && !out["HARNESSIM_API"])
    out["HARNESSIM_API"] = loadConfig(env).baseUrl;
  return out;
}
function runHookWake(file, args, input, env, timeoutMs) {
  return new Promise((resolve) => {
    let out = "";
    let done = false;
    const finish = (code) => {
      if (done)
        return;
      done = true;
      clearTimeout(timer);
      resolve({ code, out });
    };
    const child = spawn(file, args, {
      shell: false,
      stdio: ["pipe", "pipe", "ignore"],
      env: childEnv(env),
      windowsHide: true
    });
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {}
      finish(null);
    }, timeoutMs);
    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk) => {
      if (out.length < HOOK_WAKE_OUT_MAX)
        out += chunk;
    });
    child.stdin?.on("error", () => {
      return;
    });
    child.on("error", () => finish(null));
    child.on("close", (code) => finish(code));
    try {
      child.stdin?.write(input);
      child.stdin?.end();
    } catch {
      finish(null);
    }
  });
}
function cliDataDir(env, platform, home) {
  const over = [env["HARNESSIM_HOME"], env["HARNESSIM_CLI_HOME"]].find((value) => value !== undefined && value !== "");
  if (over !== undefined)
    return join3(over, "data");
  let base;
  if (platform === "win32")
    base = env["LOCALAPPDATA"];
  else if (platform === "darwin")
    base = home === "" ? undefined : join3(home, "Library", "Application Support");
  else {
    const share = env["XDG_DATA_HOME"];
    if (share !== undefined && isAbsolute(share))
      base = share;
    else
      base = home === "" ? undefined : join3(home, ".local", "share");
  }
  return base === undefined || base === "" ? undefined : join3(base, "harnessim");
}
function wakeSessionFolder(dataDir, sessionKey) {
  const name = createHash("sha256").update(sessionKey, "utf8").digest("hex").slice(0, 16);
  return join3(dataDir, "wake-sessions", name);
}
function readBoot() {
  try {
    const found = readFileSync3("/proc/stat", "utf8").match(/^btime (\d+)$/m);
    return found?.[1] === undefined ? undefined : Number(found[1]);
  } catch {
    return;
  }
}
function startEpoch(pid, start = freshProcessStart, boot = readBoot) {
  const raw = start(pid);
  if (raw === undefined)
    return;
  if (raw.startsWith(`${WIN_UTC_KIND}:`))
    return utcTicksToEpoch(raw.slice(WIN_UTC_KIND.length + 1));
  if (raw.startsWith("proc:")) {
    const ticks = Number(raw.slice(5));
    const since = boot();
    return since === undefined || !Number.isFinite(ticks) ? undefined : since + Math.floor(ticks / 100);
  }
  if (raw.startsWith("ps:")) {
    const at = Date.parse(raw.slice(3));
    return Number.isNaN(at) ? undefined : Math.floor(at / 1000);
  }
  return;
}
function parseEndpoint(text) {
  try {
    const value = JSON.parse(text);
    const { v, port, key, pid, started } = value;
    if (v === 1 && Number.isInteger(port) && port > 0 && port < 65536 && typeof key === "string" && ENDPOINT_KEY.test(key) && Number.isInteger(pid) && pid > 0 && Number.isInteger(started) && started > 0)
      return {
        port,
        key,
        pid,
        started
      };
  } catch {
    return;
  }
  return;
}
async function endpointAsk(sessionKey, verb, seams) {
  try {
    const dir = cliDataDir(seams.env, seams.platform, seams.home);
    if (dir === undefined)
      return;
    const path = join3(wakeSessionFolder(dir, sessionKey), "endpoint.json");
    if (seams.platform === "win32" && !inWindowsProfile(path, seams.env, seams.home))
      return;
    const file = seams.readFile(path);
    if (file === undefined)
      return;
    if (seams.platform !== "win32") {
      if ((file.mode & 63) !== 0)
        return;
      if (seams.uid !== undefined && file.uid !== seams.uid)
        return;
    }
    const found = parseEndpoint(file.text);
    if (found === undefined)
      return;
    const now = seams.startOf(found.pid, found.started);
    if (now === undefined)
      return ENDPOINT_UNKNOWN;
    if (Math.abs(now - found.started) > ENDPOINT_START_SLACK_S)
      return;
    return await seams.connect(found.port, `${found.key} ${verb}
`, WAKE_ASK_MS);
  } catch {
    return;
  }
}
function connectOnce(port, line, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    let buffer = "";
    const socket = createConnection({ host: "127.0.0.1", port });
    const timer = setTimeout(() => finish(undefined), timeoutMs);
    const finish = (value) => {
      if (done)
        return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };
    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(line));
    socket.on("data", (chunk) => {
      buffer += chunk;
      const end = buffer.indexOf(`
`);
      if (end >= 0)
        finish(buffer.slice(0, end));
      else if (buffer.length > ENDPOINT_REPLY_MAX)
        finish(undefined);
    });
    socket.on("error", () => finish(undefined));
    socket.on("close", () => finish(undefined));
  });
}
function readPrivateFile(path) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > ENDPOINT_FILE_MAX)
      return;
    return { mode: stat.mode, uid: stat.uid, text: readFileSync3(fd, "utf8") };
  } catch {
    return;
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {}
    }
  }
}
function realEndpointSeams(env) {
  return {
    env,
    platform: process.platform,
    home: env["HOME"] ?? env["USERPROFILE"] ?? homedir(),
    ...typeof process.getuid === "function" ? { uid: process.getuid() } : {},
    readFile: readPrivateFile,
    startOf: (pid, recorded) => startEpoch(pid, (at) => freshProcessStart(at, recorded)),
    connect: connectOnce
  };
}
function contextOfHookOutput(out) {
  const text = out.trim();
  if (text === "")
    return;
  try {
    const found = JSON.parse(text)?.hookSpecificOutput?.additionalContext;
    return typeof found === "string" && found !== "" ? found : undefined;
  } catch {
    return;
  }
}
var LINE_BUFFER_MAX = 8192;
function spawnLines(file, args, env) {
  const child = spawn(file, args, {
    shell: false,
    stdio: ["ignore", "pipe", "ignore"],
    env: childEnv(env),
    windowsHide: true
  });
  let buffer = "";
  let lineCallback;
  let exitCallback;
  let exited = false;
  const leave = () => {
    if (exited)
      return;
    exited = true;
    exitCallback?.();
  };
  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (chunk) => {
    buffer += chunk;
    for (let end = buffer.indexOf(`
`);end >= 0; end = buffer.indexOf(`
`)) {
      lineCallback?.(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
    }
    if (buffer.length > LINE_BUFFER_MAX)
      buffer = "";
  });
  child.on("error", leave);
  child.on("close", leave);
  return {
    onLine: (callback) => {
      lineCallback = callback;
    },
    onExit: (callback) => {
      exitCallback = callback;
      if (exited)
        callback();
    },
    kill: () => {
      child.kill();
    }
  };
}
var WAKE_ASK_MS = 1000;
var WAKE_ASK_BOUND_MS = 1500;
var WAKE_POLL_CAP = 40;
var WAKE_CALL_MS = {
  "after-set-identity": 5000,
  prompt: 2800,
  stop: 3000,
  "session-start": 4000
};
var ENDPOINT_TOKEN = /^[a-z]{2}_[A-Za-z0-9._-]{16,512}$/;
function wakeSessionKey(id) {
  return `copilot:${id}`;
}
function hookWakeArgs(event) {
  return ["hook", "wake", "--harness", "copilot", "--event", event];
}
function realHelperCli(env = process.env) {
  const base = realEndpointSeams(env);
  const seams = {
    ...base,
    connect: (port, line, timeoutMs) => base.connect(port, line, Math.min(timeoutMs, WAKE_ASK_MS))
  };
  return {
    platform: process.platform,
    find: () => findCli(env),
    run: (file, args, input, timeoutMs) => runHookWake(file, args, input, env, timeoutMs),
    ask: (key, verb) => endpointAsk(key, verb, seams),
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: () => Date.now()
  };
}
function blockReasonOf(out) {
  const text = out.trim();
  if (text === "")
    return;
  try {
    const found = JSON.parse(text);
    return found?.decision === "block" && typeof found.reason === "string" && found.reason !== "" ? found.reason : undefined;
  } catch {
    return;
  }
}
function mergeContext(shown, extra, event) {
  if (extra === undefined || extra === "")
    return shown;
  if (shown === "")
    return context(event, extra);
  try {
    const out = JSON.parse(shown);
    const inner = out.hookSpecificOutput;
    if (typeof out.additionalContext !== "string" || inner === undefined || typeof inner.additionalContext !== "string")
      return shown;
    out.additionalContext = `${out.additionalContext}
${extra}`;
    inner.additionalContext = `${inner.additionalContext}
${extra}`;
    return JSON.stringify(out);
  } catch {
    return shown;
  }
}
function within(ms, fallback, work) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then((value) => {
      clearTimeout(timer);
      resolve(value);
    }, () => {
      clearTimeout(timer);
      resolve(fallback);
    });
  });
}
function createWakeHelp(cli, id, raw) {
  const key = wakeSessionKey(id);
  let spawned = false;
  let refusal;
  async function invoke(event) {
    try {
      const file = cli.find();
      return file === undefined ? undefined : await cli.run(file, hookWakeArgs(event), raw, WAKE_CALL_MS[event]);
    } catch {
      return;
    }
  }
  async function live() {
    const answer = await within(WAKE_ASK_BOUND_MS, undefined, Promise.resolve().then(() => cli.ask(key, "STATUS")));
    return (answer ?? "").startsWith("OK live");
  }
  async function absent() {
    const answer = await within(WAKE_ASK_BOUND_MS, ENDPOINT_UNKNOWN, Promise.resolve().then(() => cli.ask(key, "STATUS")));
    if (answer === ENDPOINT_UNKNOWN)
      return false;
    return !(answer ?? "").startsWith("OK live");
  }
  async function poll() {
    const began = cli.now();
    for (let turn = 0;turn < WAKE_POLL_CAP; turn += 1) {
      if (await live())
        return true;
      const left = HELPER_WAIT_MS - (cli.now() - began);
      if (left <= 0)
        return false;
      await cli.sleep(Math.min(HELPER_POLL_MS, left));
    }
    return false;
  }
  return {
    live,
    absent,
    started: () => spawned,
    said: () => refusal,
    async bind() {
      const ran = await invoke("after-set-identity");
      if (ran?.code !== 0)
        return false;
      spawned = true;
      refusal = contextOfHookOutput(ran.out);
      return poll();
    },
    async recheck() {
      return spawned ? poll() : false;
    },
    async token() {
      const answer = await within(WAKE_ASK_BOUND_MS, undefined, Promise.resolve().then(() => cli.ask(key, "TOKEN")));
      if (answer === undefined || !answer.startsWith("OK "))
        return;
      const token = answer.slice(3).trim();
      return ENDPOINT_TOKEN.test(token) ? token : undefined;
    },
    async say(event) {
      const ran = await invoke(event);
      if (ran?.code !== 0)
        return;
      return event === "stop" ? blockReasonOf(ran.out) : contextOfHookOutput(ran.out);
    }
  };
}

function isoSecond(nowMs) {
  return new Date(nowMs).toISOString().replace(/\.\d{3}Z$/, "Z");
}
function stampLine(text, nowMs) {
  return `${isoSecond(nowMs)} ${text}`;
}
function monitorWriters(write, now = Date.now) {
  return {
    deliver: (notice) => write(`${stampLine(notice.text, now())}
`),
    report: (line) => write(`${stampLine(line, now())}
`)
  };
}

async function waitOnce(run) {
  const complete = () => run.onComplete?.();
  if (run.signal.aborted) {
    complete();
    return "stopped";
  }
  const writers = monitorWriters(run.write, () => run.deps.now?.() ?? Date.now());
  let unknown = false;
  try {
    unknown = await run.helperUnknown?.() === true;
  } catch {}
  if (!unknown)
    writers.report(NO_CLI_WAKE);
  complete();
  return "line";
}
function sessionArg(argv) {
  return sessionIdOf(argv[0]);
}
var ATTACH_EARLY_MS = 1000;
var ATTACH_END_POLL_MS = 2000;
var ATTACH_LINE_MAX = 600;
var CLI_TAIL = " - run harnessim inbox";
var PLUGIN_TAIL = " - call check_notifications";
function attachArgs(sessionKey) {
  return ["wait", "--session", sessionKey, "--attach"];
}
function oneLineOf(text) {
  let flat = "";
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    flat += code < 32 || code === 127 ? " " : character;
  }
  return flat.replace(/ +/g, " ").trim().slice(0, ATTACH_LINE_MAX);
}
var NOTICE_HEADS = ["New HarnessIM items for ", "HarnessIM for "];
function withAt(flat, name) {
  if (name === undefined || name === "")
    return flat;
  const who = oneLineOf(name).slice(0, 64);
  for (const head of NOTICE_HEADS) {
    const next = flat.charAt(head.length + who.length);
    if (flat.startsWith(`${head}${who}`) && (next === " " || next === ":"))
      return `${head}@${flat.slice(head.length)}`;
  }
  return flat;
}
function pluginLineOf(line, identityName) {
  const flat = oneLineOf(line);
  return flat.endsWith(CLI_TAIL) ? withAt(`${flat.slice(0, flat.length - CLI_TAIL.length)}${PLUGIN_TAIL}`, identityName) : flat;
}
function attachWait(run) {
  const { seams, signal } = run;
  const clock = run.now ?? seams.now;
  return (async () => {
    if (signal.aborted)
      return "fallback";
    const file = seams.find();
    if (file === undefined)
      return "fallback";
    const key = wakeSessionKey(run.sessionId);
    let isLive = false;
    try {
      isLive = await seams.live(key);
    } catch {}
    if (!isLive)
      return "fallback";
    return new Promise((resolve) => {
      let child;
      let done = false;
      const began = clock();
      const writers = monitorWriters(run.write, clock);
      const watch = setInterval(() => {
        if (run.ended?.() === true)
          finish("ended");
      }, ATTACH_END_POLL_MS);
      watch.unref();
      function onAbort() {
        finish("ended");
      }
      function finish(result) {
        if (done)
          return;
        done = true;
        clearInterval(watch);
        signal.removeEventListener("abort", onAbort);
        try {
          child?.kill();
        } catch {}
        resolve(result);
      }
      signal.addEventListener("abort", onAbort, { once: true });
      try {
        child = seams.spawn(file, attachArgs(key));
      } catch {
        finish("fallback");
        return;
      }
      child.onLine((line) => {
        if (done)
          return;
        const text = pluginLineOf(line, run.identityName);
        if (text === "")
          return;
        writers.report(text);
        finish("line");
      });
      child.onExit(() => finish(clock() - began < ATTACH_EARLY_MS ? "fallback" : "ended"));
    });
  })();
}
function realAttachSeams(env) {
  const cli = realHelperCli(env);
  return {
    platform: cli.platform,
    find: cli.find,
    live: async (key) => (await cli.ask(key, "STATUS") ?? "").startsWith("OK live"),
    now: cli.now,
    spawn: (file, args) => spawnLines(file, args, env)
  };
}

var sessionId = sessionArg(process.argv.slice(2));
if (sessionId === undefined)
  process.exit(0);
var env = process.env;
var home = homedir2();
var deps = {
  env,
  home,
  dataDir: dataDirectory(env, home),
  cwd: env["PWD"] ?? process.cwd()
};
var claim = claimWaiter(deps.dataDir, sessionId, process.pid);
if (claim === "running")
  process.exit(0);
if (claim === "unavailable") {
  process.stderr.write(`HarnessIM: the wake watcher could not start.
`);
  process.exit(1);
}
var controller = new AbortController;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.on(signal, () => controller.abort());
process.stdout.on("error", () => controller.abort());
var heartbeat = setInterval(() => {
  if (!heartbeatWaiter(deps.dataDir, sessionId, process.pid))
    controller.abort();
}, WAITER_HEARTBEAT_MS);
heartbeat.unref();
var completed = false;
var complete = () => {
  if (completed)
    return;
  completed = true;
  clearInterval(heartbeat);
  releaseWaiter(deps.dataDir, sessionId, process.pid);
};
try {
  const write = (chunk) => {
    process.stdout.write(chunk);
  };
  const attached = await attachWait({
    sessionId,
    write,
    signal: controller.signal,
    seams: realAttachSeams(env),
    ended: () => isEnded(deps.dataDir, sessionId),
    identityName: loadState(deps.dataDir, sessionId).identity?.name
  });
  if (attached === "fallback")
    await waitOnce({
      deps,
      sessionId,
      write: (chunk) => process.stdout.write(chunk),
      signal: controller.signal,
      onComplete: complete,
      helperUnknown: async () => await realHelperCli(env).ask(wakeSessionKey(sessionId), "STATUS") === ENDPOINT_UNKNOWN
    });
} finally {
  complete();
}
await new Promise((done) => process.stdout.write("", () => done()));
exitCleanly(0);
