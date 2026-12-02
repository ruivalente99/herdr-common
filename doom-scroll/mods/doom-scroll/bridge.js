import { appHome, checking, exec, readTextFile } from "herdr";

function simpleHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function randomToken() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function randomPort() {
  return 47200 + Math.floor(Math.random() * 14000);
}

/**
 * Manages the native macOS WKWebView companion process (`doom-scroll-host`).
 * Compiles once on demand via `swiftc`, communicates over localhost HTTP JSON,
 * and tears down cleanly on close or heartbeat timeout.
 */
export class NativeBridge {
  constructor() {
    this.status = "idle"; // "idle" | "compiling" | "starting" | "ready" | "error" | "unsupported"
    this.error = null;
    this.port = null;
    this.token = null;
    this.pid = null;
    this.starting = false;
    this.lastPayloadKey = "";
    this.lastHeartbeatAt = 0;
    this.retryAfter = 0;
  }

  baseUrl() {
    return this.port ? `http://127.0.0.1:${this.port}` : null;
  }

  headers() {
    return {
      "Content-Type": "application/json",
      "X-Doom-Token": this.token ?? "",
    };
  }

  async ensureStarted(onChange) {
    if (checking()) return false;
    if (this.status === "ready") return true;
    if (this.starting || Date.now() < this.retryAfter) return false;
    this.starting = true;
    this.error = null;
    try {
      const home = appHome();
      const swiftSrc = `${home}/mods/doom-scroll/native/doom-scroll-host.swift`;
      const sourceText = await readTextFile(swiftSrc);
      if (!sourceText) {
        this.status = "error";
        this.error = "Missing native/doom-scroll-host.swift";
        onChange?.();
        return false;
      }

      const hash = simpleHash(sourceText);
      // Store compiled binary & logs outside mods/ so Herdr's mod file-watcher never hot-reloads on launch.
      const binDir = `${home}/data/doom-scroll`;
      // Keep a stable executable path so WKWebsiteDataStore cookies/login survive updates.
      const binPath = `${binDir}/doom-scroll-host`;
      const hashPath = `${binDir}/doom-scroll-host.sha`;
      const logPath = `${binDir}/host.log`;
      const currentHash = (await readTextFile(hashPath))?.trim() ?? "";

      const check = await exec("test", ["-x", binPath]);
      if (check.code !== 0 || currentHash !== hash) {
        this.status = "compiling";
        onChange?.();
        await exec("mkdir", ["-p", binDir]);
        const compile = await exec("swiftc", [
          "-O",
          "-framework", "Cocoa",
          "-framework", "WebKit",
          "-framework", "Network",
          swiftSrc,
          "-o", `${binPath}.tmp`,
        ], { timeout: 120000 });
        if (compile.code !== 0) {
          this.status = "error";
          this.error = (compile.stderr || compile.stdout || "swiftc failed").trim().slice(0, 220);
          onChange?.();
          return false;
        }
        await exec("mv", ["-f", `${binPath}.tmp`, binPath]);
        await exec("sh", ["-c", `printf '%s\\n' "$1" > "$2"`, "write-sha", hash, hashPath]);
      }

      this.status = "starting";
      onChange?.();

      const port = randomPort();
      const token = randomToken();
      // Launch detached so `exec` returns the spawned PID immediately.
      const launch = await exec("sh", [
        "-c",
        `nohup "$1" --port "$2" --token "$3" >"$4" 2>&1 & echo $!`,
        "doom-scroll-launch",
        binPath,
        String(port),
        token,
        logPath,
      ]);
      if (launch.code !== 0) {
        this.status = "error";
        this.error = (launch.stderr || "Failed to launch native helper").trim().slice(0, 200);
        onChange?.();
        return false;
      }

      this.port = port;
      this.token = token;
      this.pid = Number(launch.stdout.trim()) || null;

      // Poll health briefly until the listener binds.
      for (let attempt = 0; attempt < 25; attempt++) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/health`, {
            headers: { "X-Doom-Token": token },
          });
          if (res.ok) {
            this.status = "ready";
            this.lastPayloadKey = "";
            this.lastHeartbeatAt = Date.now();
            onChange?.();
            return true;
          }
        } catch {}
        await exec("sleep", ["0.12"]);
      }

      this.status = "error";
      this.error = "Native player did not respond in time";
      onChange?.();
      return false;
    } catch (err) {
      this.status = "error";
      this.error = String(err?.message ?? err).slice(0, 200);
      onChange?.();
      return false;
    } finally {
      this.starting = false;
    }
  }

  async syncState(payload, force = false) {
    if (checking() || this.status !== "ready") return false;
    const now = Date.now();
    const key = JSON.stringify(payload);
    if (!force && key === this.lastPayloadKey && now - this.lastHeartbeatAt < 2000) {
      return true;
    }
    try {
      const res = await fetch(`${this.baseUrl()}/state`, {
        method: "POST",
        headers: this.headers(),
        body: key,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let data = null;
      try { data = await res.json(); } catch {}
      this.lastPayloadKey = key;
      this.lastHeartbeatAt = now;
      return {
        ok: true,
        loginClosed: Boolean(data?.loginClosed),
        signedIn: data?.signedIn && typeof data.signedIn === "object" ? data.signedIn : null,
      };
    } catch {
      const deadPid = this.pid;
      this.status = "idle";
      this.port = null;
      this.token = null;
      this.pid = null;
      this.lastPayloadKey = "";
      this.retryAfter = Date.now() + 2500;
      if (deadPid) {
        try { await exec("kill", ["-TERM", String(deadPid)]); } catch {}
      }
      return { ok: false, loginClosed: false, signedIn: null };
    }
  }

  async command(name, args = {}) {
    if (checking() || this.status !== "ready") return false;
    try {
      const res = await fetch(`${this.baseUrl()}/command`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ command: name, ...args }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async importCookies(cookies) {
    if (checking() || !Array.isArray(cookies) || !cookies.length) return { ok: false, imported: 0 };
    if (this.status !== "ready") {
      const started = await this.ensureStarted();
      if (!started) return { ok: false, imported: 0 };
    }
    try {
      const res = await fetch(`${this.baseUrl()}/cookies`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ cookies }),
      });
      if (!res.ok) return { ok: false, imported: 0 };
      const data = await res.json();
      return { ok: true, imported: Number(data?.imported) || cookies.length };
    } catch {
      return { ok: false, imported: 0 };
    }
  }

  async restart(onChange) {
    await this.shutdown();
    this.status = "idle";
    this.error = null;
    onChange?.();
    return this.ensureStarted(onChange);
  }

  async shutdown() {
    if (checking()) return;
    const url = this.baseUrl();
    const pid = this.pid;
    this.status = "idle";
    this.port = null;
    this.token = null;
    this.pid = null;
    this.lastPayloadKey = "";
    if (url) {
      try {
        await fetch(`${url}/quit`, { method: "POST", headers: this.headers() });
        return;
      } catch {}
    }
    if (pid) {
      try { await exec("kill", ["-TERM", String(pid)]); } catch {}
    }
  }
}
