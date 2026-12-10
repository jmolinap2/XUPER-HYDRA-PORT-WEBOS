"use strict";

var fs = require("fs"),
  url = require("url"),
  sourcePath = "/tmp/xuper-nuvtune-sources.json",
  empty = { details: {}, sources: {} },
  cached = empty,
  checkedAt = 0,
  revision = "";

function readSources() {
  var now = Date.now();
  if (now - checkedAt < 2000) return cached;
  checkedAt = now;
  try {
    var stat = fs.statSync(sourcePath);
    if (!stat.isFile() || stat.size > 20 * 1024 * 1024) throw new Error("Inventario de fuentes inválido");
    var next = String(stat.mtime.getTime()) + ":" + stat.size;
    if (next !== revision) {
      var data = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
      cached = data && data.details && data.sources ? data : empty;
      revision = next;
    }
  } catch (error) {
    cached = empty;
    revision = "";
  }
  return cached;
}

function validId(id) {
  return typeof id === "string" && /^nt-(?:m|s)-\d+(?:-s\d+(?:-e\d+)?)?$/.test(id);
}

function ownEntry(table, id) {
  return validId(id) && Object.prototype.hasOwnProperty.call(table, id) ? table[id] : null;
}

function detail(id) {
  return ownEntry(readSources().details, id);
}

function resolve(id) {
  var stream = ownEntry(readSources().sources, id);
  if (!stream || typeof stream.url !== "string" || !/^https:\/\//i.test(stream.url)) return null;
  var target = url.parse(stream.url);
  if (!target.hostname || target.auth) return null;
  if (stream.mime !== "video/mp4" && stream.mime !== "application/x-mpegurl") return null;
  return { url: stream.url, mime: stream.mime };
}

module.exports = { validId: validId, detail: detail, resolve: resolve };
