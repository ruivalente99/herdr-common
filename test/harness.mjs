// Shared test harness helpers for Herdr pack suites (zero dependencies).
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

export function makeReader(root) {
  const read = (path) => readFileSync(resolve(root, path), "utf8");
  const json = (path) => JSON.parse(read(path));
  const exists = (path) => existsSync(resolve(root, path));
  const files = (path) => readdirSync(resolve(root, path), { withFileTypes: true }).flatMap((item) =>
    item.isDirectory() ? files(`${path}/${item.name}`) : [`${path}/${item.name}`]);
  return { root, read, json, exists, files };
}

export const stripImports = (source) => source.replace(/^import .*;\n/gm, "");
export const stripModule = (source) => stripImports(source).replace(/^export (const|function|let|var) /gm, "$1 ");

export function findLayoutNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findLayoutNode(child, id);
    if (found) return found;
  }
  return null;
}

export function contrast(a, b) {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return channels.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

export function nativeTheme(palette) {
  return {
    ...palette,
    ...palette.colors,
    ...Object.fromEntries(palette.ansi.map((color, i) => [`ansi${i}`, color])),
  };
}

export function checkColors(nodes, palette) {
  const allowed = new Set([
    palette.background, palette.foreground, ...palette.ansi,
    ...Object.values(palette.colors), `${palette.colors.done}1f`, "#fff3cf",
  ]);
  for (const node of nodes) {
    for (const [method, color] of node.calls) {
      if (["bg", "text_color", "border_color"].includes(method)) {
        assert(allowed.has(color), `Unscoped ${method} color: ${color}`);
      }
    }
  }
}

export function createUi({ trackKids = false } = {}) {
  const nodes = [];
  function element(asset) {
    const node = trackKids ? { asset, calls: [], kids: [] } : { asset, calls: [] };
    const proxy = new Proxy(node, {
      get(target, key) {
        if (key in target) return target[key];
        if (key === "when") return (condition, fn) => (condition ? fn(proxy) : proxy);
        if (trackKids && key === "child") return (child) => { target.kids.push(child); return proxy; };
        if (trackKids && key === "children") return (children) => { target.kids.push(...children); return proxy; };
        return (...args) => { target.calls.push([key, ...args]); return proxy; };
      },
    });
    nodes.push(node);
    return proxy;
  }
  return {
    nodes,
    View: class {},
    div: () => element(),
    image: element,
    svg: element,
    h_flex: () => element(),
    v_flex: () => element(),
  };
}

export const callsOf = (nodes, method) => nodes.flatMap((node) => node.calls.filter((call) => call[0] === method));
export const hasText = (nodes, text) => callsOf(nodes, "child").some((call) => call[1] === text);
export const byId = (nodes, id) => nodes.find((node) => node.calls.some((call) => call[0] === "id" && call[1] === id));
