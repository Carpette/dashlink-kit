// Tests de l'outil du kit : node --test tools/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, "dashlink.mjs");
const run = (...a) => execFileSync(process.execPath, [TOOL, ...a], { encoding: "utf8" });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dashlink-kit-"));

/** Journal btsnoop H4 synthétique : connexion L2CAP RFCOMM, une trame UIH dans chaque sens, une écriture et une notification ATT. */
function btsnoop() {
  const recs = [];
  let t = 0x00e03ab44a676000n; // une date quelconque, en µs
  const acl = (incoming, handle, cid, payload) => {
    const l2 = Buffer.concat([Buffer.from([payload.length & 255, payload.length >> 8, cid & 255, cid >> 8]), payload]);
    const d = Buffer.concat([Buffer.from([0x02, handle & 255, ((handle >> 8) & 15) | 0x20, l2.length & 255, l2.length >> 8]), l2]);
    const h = Buffer.alloc(24);
    h.writeUInt32BE(d.length, 0); h.writeUInt32BE(d.length, 4); h.writeUInt32BE(incoming ? 1 : 0, 8); h.writeBigUInt64BE((t += 10_000n), 16);
    recs.push(h, d);
  };
  const sig = (incoming, code, id, data) => acl(incoming, 1, 1, Buffer.concat([Buffer.from([code, id, data.length, 0]), data]));
  sig(false, 2, 7, Buffer.from([3, 0, 0x40, 0])); // demande : PSM 3 (RFCOMM), CID source 0x0040
  sig(true, 3, 7, Buffer.from([0x41, 0, 0x40, 0, 0, 0, 0, 0])); // réponse : CID 0x0041, réussi
  const uih = (dlci, data) => Buffer.concat([Buffer.from([(dlci << 2) | 3, 0xef, (data.length << 1) | 1]), data, Buffer.from([0x9a])]);
  acl(false, 1, 0x41, uih(4, Buffer.from("IceP")));
  acl(true, 1, 0x40, uih(4, Buffer.from([1, 2, 3])));
  acl(false, 2, 4, Buffer.from([0x52, 0x2a, 0x00, 0xaa, 0xbb])); // écriture sans réponse, handle 0x002a
  acl(true, 2, 4, Buffer.from([0x1b, 0x2c, 0x00, 0x01])); // notification, handle 0x002c
  const head = Buffer.alloc(16); head.write("btsnoop\0", 0, "latin1"); head.writeUInt32BE(1, 8); head.writeUInt32BE(1002, 12);
  return Buffer.concat([head, ...recs]);
}

/** pcap Ethernet : les paquets reçus d'une capture DashLink, envoyés par l'écran 192.168.1.1:2002 au téléphone. */
function pcapFrom(capture) {
  const recs = [];
  for (const l of capture.split("\n")) {
    const c = l.split("\t");
    if (c.length < 4 || c[1] !== "<") continue;
    const pl = Buffer.from(c[3], "hex"), udp = Buffer.alloc(8), ip = Buffer.alloc(20);
    udp.writeUInt16BE(2002, 0); udp.writeUInt16BE(2002, 2); udp.writeUInt16BE(8 + pl.length, 4);
    ip[0] = 0x45; ip.writeUInt16BE(28 + pl.length, 2); ip[8] = 64; ip[9] = 17; Buffer.from([192, 168, 1, 1]).copy(ip, 12); Buffer.from([192, 168, 1, 20]).copy(ip, 16);
    const eth = Buffer.concat([Buffer.alloc(12), Buffer.from([8, 0]), ip, udp, pl]);
    const h = Buffer.alloc(16), ms = Number(c[0]);
    h.writeUInt32LE(1_700_000_000 + Math.floor(ms / 1000), 0); h.writeUInt32LE((ms % 1000) * 1000, 4); h.writeUInt32LE(eth.length, 8); h.writeUInt32LE(eth.length, 12);
    recs.push(h, eth);
  }
  const g = Buffer.alloc(24); g.writeUInt32LE(0xa1b2c3d4, 0); g.writeUInt16LE(2, 4); g.writeUInt16LE(4, 6); g.writeUInt32LE(65535, 16); g.writeUInt32LE(1, 20);
  return Buffer.concat([g, ...recs]);
}

test("import d'un journal Bluetooth : RFCOMM et BLE", () => {
  const f = path.join(tmp, "hci.log"), out = path.join(tmp, "bt.txt");
  fs.writeFileSync(f, btsnoop());
  run("import", f, out);
  const lines = fs.readFileSync(out, "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t").slice(1).join(" "));
  assert.deepEqual(lines, ["> rfcomm-2 49636550", "< rfcomm-2 010203", "> att-002a aabb", "< att-002c 01"]);
});

test("import d'une capture réseau, puis rejeu face au module Tripper", () => {
  const orig = fs.readFileSync(path.join(HERE, "../examples/tripper/capture-exemple.txt"), "utf8");
  const f = path.join(tmp, "wifi.pcap"), out = path.join(tmp, "wifi.txt");
  fs.writeFileSync(f, pcapFrom(orig));
  assert.match(run("import", f, out), /avec l'écran 192\.168\.1\.1/);
  const got = fs.readFileSync(out, "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  const want = orig.split("\n").filter((l) => l.split("\t")[1] === "<");
  assert.equal(got.length, want.length);
  assert.deepEqual(got.map((l) => l.split("\t")[3]), want.map((l) => l.split("\t")[3]));
  // Liaison renommée comme le module l'ouvre (rx : port 2002), puis rejouée.
  fs.writeFileSync(out, fs.readFileSync(out, "utf8").replaceAll("\tudp-2002\t", "\trx\t"));
  assert.match(run("replay", path.join(HERE, "../examples/tripper"), out, "--quiet"), /7 paquets de l'écran rejoués.*Module resté en marche/s);
});

test("diff désigne le premier écart", () => {
  const a = path.join(tmp, "a.txt"), b = path.join(tmp, "b.txt");
  fs.writeFileSync(a, "0\t<\trx\t00300001\n40\t>\tcmd\t00310001\n");
  fs.writeFileSync(b, "0\t<\trx\t00300001\n150\t<\trx\t00160002\n");
  const r = run("diff", a, b, "--depuis", "0030");
  assert.match(r, /Premier écart : paquet 2/);
  assert.match(r, /b\.txt : le téléphone n'envoie rien ensuite/);
});

test("bibliothèques du kit : valeurs de contrôle", async () => {
  const vm = await import("node:vm");
  const ctx = vm.createContext({});
  for (const f of ["crc.js", "tlv.js", "h264.js"]) vm.runInContext(fs.readFileSync(path.join(HERE, "../lib", f), "utf8"), ctx);
  // Octets créés dans le contexte du module, comme dans le bac à sable.
  const U8 = vm.runInContext("Uint8Array", ctx);
  const u = (s) => U8.from(Buffer.from(s));
  ctx.check = u("123456789");
  assert.equal(vm.runInContext("[crc8(check), crc16Ccitt(check), crc16Xmodem(check), crc16Modbus(check), crc32(check)].join()", ctx), [0xf4, 0x29b1, 0x31c3, 0x4b37, 0xcbf43926].join());
  ctx.t = u("\x01\x02ab\x07\x00");
  assert.equal(vm.runInContext("JSON.stringify(tlvRead(t).map(x => [x.type, x.value.length])) + '|' + tlvWrite(tlvRead(t)).join()", ctx), "[[1,2],[7,0]]|" + [...Buffer.from("\x01\x02ab\x07\x00")].join());
  ctx.au = U8.from([0, 0, 0, 1, 0x67, 1, 2, 0, 0, 0, 1, 0x68, 3, 0, 0, 1, 0x65, ...new Array(3000).fill(9)]);
  assert.equal(vm.runInContext("h264Nals(au).map(n => n.type + ':' + n.data.length).join()", ctx), "7:3,8:2,5:3001");
  const r = vm.runInContext("(() => { const r = rtpH264(h264Nals(au)[2].data, { seq: 65535, timestamp: 90000, ssrc: 1, mtu: 1400 }); return [r.packets.length, r.packets[0][13] >> 6, r.packets[2][13] >> 6, r.packets[2][1] >> 7, r.seq].join(); })()", ctx);
  assert.equal(r, "3,2,1,1,2"); // 3 fragments, début, fin, marqueur sur le dernier, numéro qui boucle
});

// ---- contrat 2 : écoute TCP (écran qui se connecte au téléphone, Kove), Wi-Fi tardif, écritures BLE à l'arrêt ----

const SVC = "0000e0ff-3c17-d293-8e48-14fe2e4da212", CHR = "0000ffe1-0000-1000-8000-00805f9b34fb";
const KOVE_MANIFEST = { api: 2, id: "org.test.kove", name: "Kove test", version: "1.0.0", author: "Test",
  screen: { main: "moto.js", wifi: { tcp: [17818, 15456, 15457] }, bluetooth: { ble: { [SVC]: [CHR] } } } };
const KIT = await import("./dashlink.mjs");
const { Broker, manifestOf, consentLines } = KIT;
const manifest = (o) => manifestOf(new Map([["manifest.json", Buffer.from(JSON.stringify(o))], ["moto.js", Buffer.from("")]]));

test("contrat 2 : règles de l'écoute TCP, du diagnostic BLE et de l'arrêt", () => {
  const m = manifest(KOVE_MANIFEST);
  assert.ok(consentLines(m).some((l) => l.includes("Accepter les connexions") && l.includes("15456, 15457, 17818")));
  assert.throws(() => manifest({ ...KOVE_MANIFEST, api: 3 }), /1 ou 2/);
  const bike = { wifi: { address: "192.168.10.2", prefix: 24 }, bluetooth: "00:11:22:33:44:55", gateway: "192.168.10.1" };
  const b = new Broker(m, [], bike);
  const one = (a) => { const r = b.handle([a], 0); return r.ok[0] ?? r.refused[0]; };
  assert.equal(one({ type: "open", channel: "ctl", kind: "tcp", server: true, localPort: 17818 }).localPort, 17818);
  assert.match(one({ type: "open", channel: "x", kind: "tcp", server: true, localPort: 17818 }), /déjà en écoute/);
  assert.match(one({ type: "open", channel: "x", kind: "tcp", server: true, localPort: 80 }), /non déclaré/);
  assert.match(one({ type: "open", channel: "x", kind: "tcp", server: true, localPort: 15456, host: "192.168.10.1" }), /localPort/);
  one({ type: "close", channel: "ctl" });
  assert.equal(one({ type: "open", channel: "ctl", kind: "tcp", server: true, localPort: 17818 }).server, true);
  assert.match(new Broker(manifest({ ...KOVE_MANIFEST, api: 1 }), [], bike).handle([{ type: "open", channel: "c", kind: "tcp", server: true, localPort: 17818 }], 0).refused[0], /contrat 2/);
  assert.match(new Broker(m, [], { bluetooth: "00:11:22:33:44:55" }).handle([{ type: "open", channel: "c", kind: "tcp", server: true, localPort: 17818 }], 0).refused[0], /network/);
  // Images : débit et bandeaux de l'écran.
  const mf = manifest({ ...KOVE_MANIFEST, screen: { ...KOVE_MANIFEST.screen, frames: { maxWidth: 1024, maxHeight: 1024, maxFps: 30, formats: ["h264"] } } });
  const bf = new Broker(mf, [], bike);
  const fr = (x) => { const r = bf.handle([{ type: "frames", width: 600, height: 1024, fps: 30, format: "h264", ...x }], 0); return r.ok[0] ?? r.refused[0]; };
  assert.deepEqual(fr({ bitrate: 3_000_000, insets: { top: 115, bottom: 91 } }).insets, { top: 115, bottom: 91 });
  assert.match(fr({ bitrate: 50_000_000 }), /bitrate/);
  assert.match(fr({ insets: { top: 600, bottom: 500 } }), /insets/);
  // inspect accepté avec un manifeste seulement BLE.
  const ble = manifest({ ...KOVE_MANIFEST, screen: { main: "moto.js", bluetooth: { ble: { [SVC]: [CHR] } } } });
  assert.equal(new Broker(ble, [], { bluetooth: "00:11:22:33:44:55" }).handle([{ type: "inspect" }], 0).ok[0].type, "inspect");
  // Arrêt : envois et 4 écritures BLE au plus.
  one({ type: "open", channel: "g", kind: "ble" });
  const w = { type: "bleWrite", channel: "g", service: SVC, characteristic: CHR, data: { b64: "AQ==" } };
  assert.deepEqual(b.handleStop([w, w, w, w, w, { type: "log", text: "x" }], 0).ok.map((c) => c.type), ["bleWrite", "bleWrite", "bleWrite", "bleWrite"]);
});

test("contrat 2 : rejeu d'un écran qui se connecte au téléphone après le Bluetooth", () => {
  const dir = path.join(tmp, "kove");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(KOVE_MANIFEST));
  // Pilote minimal : BLE d'abord, écoute à l'arrivée du Wi-Fi, écho du battement, « Mirror OFF » à l'arrêt.
  fs.writeFileSync(path.join(dir, "moto.js"), `
    const S = "${SVC}", C = "${CHR}";
    globalThis.dashlinkModule = { onEvent(evs) { const out = [];
      for (const e of evs) {
        if (e.type === "start") out.push({ type: "open", channel: "g", kind: "ble", mtu: 512 });
        if (e.type === "network" && e.joined) out.push({ type: "open", channel: "ctl", kind: "tcp", server: true, localPort: 17818 });
        if (e.type === "opened" && e.channel === "ctl") out.push({ type: "log", text: "écran " + e.host + ":" + e.port });
        if (e.type === "recv" && e.channel === "ctl") out.push({ type: "send", channel: "ctl", data: e.data });
        if (e.type === "stop") out.push({ type: "bleWrite", channel: "g", service: S, characteristic: C, data: new Uint8Array([0x7b, 0x7d]), response: false });
      } return out; } };`);
  const cap = path.join(tmp, "kove.txt");
  fs.writeFileSync(cap, "# passerelle: 192.168.10.1\n# mtu: 512\n0\t<\tg\t7b7d\n#! 400 Wi-Fi rejoint : 192.168.10.2/24\n900\t<\tctl\t020100000000\n1900\t<\tctl\t020100000000\n");
  const r = run("replay", dir, cap);
  assert.match(r, /rejoint après le démarrage/);
  assert.match(r, /Wi-Fi rejoint : 192\.168\.10\.20\/24/);
  assert.match(r, /écoute ctl sur 192\.168\.10\.20:17818/);
  assert.match(r, /l'écran 192\.168\.10\.1:\d+ se connecte à ctl/);
  assert.match(r, /info écran 192\.168\.10\.1:\d+/);
  assert.equal((r.match(/→ ctl {2}020100000000/g) ?? []).length, 2); // écho de chaque battement
  assert.match(r, /→ g 0000ffe1 {2}7b7d/); // écriture BLE du lot d'arrêt
  assert.doesNotMatch(r, /REFUSÉ/);
  assert.match(r, /Module resté en marche/);
});

test("import pcap : liaison nommée par le port du téléphone quand l'écran ouvre la connexion", () => {
  const recs = [];
  const tcp = (src, dst, sp, dp, flags, pl, ms) => {
    const t = Buffer.alloc(20); t.writeUInt16BE(sp, 0); t.writeUInt16BE(dp, 2); t[12] = 5 << 4; t[13] = flags;
    const ip = Buffer.alloc(20); ip[0] = 0x45; ip.writeUInt16BE(40 + pl.length, 2); ip[8] = 64; ip[9] = 6; Buffer.from(src).copy(ip, 12); Buffer.from(dst).copy(ip, 16);
    const eth = Buffer.concat([Buffer.alloc(12), Buffer.from([8, 0]), ip, t, pl]);
    const h = Buffer.alloc(16); h.writeUInt32LE(1_700_000_000, 0); h.writeUInt32LE(ms * 1000, 4); h.writeUInt32LE(eth.length, 8); h.writeUInt32LE(eth.length, 12);
    recs.push(h, eth);
  };
  const scr = [192, 168, 10, 1], phone = [192, 168, 10, 2];
  tcp(scr, phone, 51234, 17818, 0x02, Buffer.alloc(0), 0); // SYN de l'écran vers le téléphone
  tcp(phone, scr, 17818, 51234, 0x12, Buffer.alloc(0), 1); // SYN-ACK
  tcp(scr, phone, 51234, 17818, 0x18, Buffer.from([2, 1, 0, 0, 0, 0]), 2);
  tcp(phone, scr, 17818, 51234, 0x18, Buffer.from([2, 1, 0, 0, 0, 0]), 3);
  const g = Buffer.alloc(24); g.writeUInt32LE(0xa1b2c3d4, 0); g.writeUInt16LE(2, 4); g.writeUInt16LE(4, 6); g.writeUInt32LE(65535, 16); g.writeUInt32LE(1, 20);
  const f = path.join(tmp, "kove.pcap"), out = path.join(tmp, "kove-import.txt");
  fs.writeFileSync(f, Buffer.concat([g, ...recs]));
  run("import", f, out);
  const lines = fs.readFileSync(out, "utf8").split("\n").filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t").slice(1).join(" "));
  assert.deepEqual(lines, ["< tcp-17818 020100000000", "> tcp-17818 020100000000"]);
});

test("contrat 2 : QR code de l'écran (screen.detect.qr), mêmes lectures que l'appli", () => {
  const { readQr } = KIT;
  const qr = { prefix: ["http://g.thinkerride.com?", "https://g.thinkerride.com?", ""], fields: ["ssid", "password"],
    keys: { ssid: "ssid", password: "pwd" }, ignore: ["http://g.thinkerride.com/download"], bluetoothName: "ssid" };
  const m = manifest({ ...KOVE_MANIFEST, screen: { ...KOVE_MANIFEST.screen, detect: { bluetoothName: ["CQKY"], qr } } });
  const want = { ssid: "CQKY_123456789", password: "12345678", wpa3: false, bluetoothName: "CQKY_123456789" };
  assert.deepEqual(readQr(m.screen.qr, "http://g.thinkerride.com?CQKY_123456789&12345678&ap=1"), want);
  assert.deepEqual(readQr(m.screen.qr, "CQKY_123456789&12345678&ap=1"), want);
  assert.deepEqual(readQr(m.screen.qr, "?ssid=CQKY_123456789&pwd=12345678&ap=1"), want);
  assert.equal(readQr(m.screen.qr, "?ssid=CQKY_1&pwd=ab%20cd%25efgh&ap=1").password, "ab cd%efgh");
  assert.throws(() => readQr(m.screen.qr, "http://g.thinkerride.com/download"), /appli de la marque/);
  assert.throws(() => readQr(m.screen.qr, "CQKY_1&court"), /mot de passe/);
  assert.throws(() => manifest({ ...KOVE_MANIFEST, api: 1, screen: { ...KOVE_MANIFEST.screen, detect: { qr } } }), /contrat 2/);
  assert.throws(() => manifest({ ...KOVE_MANIFEST, screen: { ...KOVE_MANIFEST.screen, detect: { qr: { prefix: [""], fields: ["password"] } } } }), /SSID/);
  // Ligne de commande : ce que le développeur vérifie avant de publier.
  const dir = path.join(tmp, "kove-qr");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ ...KOVE_MANIFEST, screen: { ...KOVE_MANIFEST.screen, detect: { qr } } }));
  fs.writeFileSync(path.join(dir, "moto.js"), "globalThis.dashlinkModule = { onEvent() { return []; } };");
  assert.match(run("qr", dir, "CQKY_123456789&12345678&ap=1"), /Wi-Fi « CQKY_123456789 », mot de passe de 8 caractères.*\n.*sous le nom « CQKY_123456789 »/);
});

test("réglages du module : validation et valeurs données au module", () => {
  const { settingValues } = KIT;
  const base = { api: 2, id: "org.test.r", name: "R", version: "1.0.0", author: "T", screen: { main: "moto.js", wifi: { udp: [2000] } } };
  const m = manifest({ ...base, settings: [
    { id: "bitrate", label: "Netteté", type: "choice", default: 3000000, options: [{ value: 1500000, label: "Économe" }, { value: 3000000, label: "Normale" }] },
    { id: "fps", label: "Images par seconde", type: "number", default: 10, min: 4, max: 30, unit: "i/s" },
    { id: "beat", label: "Battement", type: "toggle", default: true }] });
  assert.deepEqual(settingValues(m), { bitrate: 3000000, fps: 10, beat: true });
  assert.deepEqual(settingValues(m, { bitrate: 1500000, fps: 40, beat: "oui", autre: 1 }), { bitrate: 1500000, fps: 10, beat: true });
  const bad = (settings, re) => assert.throws(() => manifest({ ...base, settings }), re);
  bad([{ id: "fps", label: "x", type: "number", default: 40, min: 4, max: 30 }], /default/);
  bad([{ id: "c", label: "x", type: "choice", default: "z", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] }], /default/);
  bad([{ id: "t", label: "x", type: "toggle", default: 1 }], /true ou false/);
  bad([{ id: "t", label: "x", type: "text", default: "" }], /toggle, number ou choice/);
  bad([{ id: "t", label: "x", type: "toggle", default: true }, { id: "t", label: "y", type: "toggle", default: false }], /double/);
});

test("module Tripper : réglages appliqués au démarrage, puis en roulant", async () => {
  const vm = await import("node:vm");
  const ctx = vm.createContext({ DashLink: { random: (n) => new Uint8Array(n).fill(7) } });
  vm.runInContext(fs.readFileSync(path.join(HERE, "../examples/tripper/moto.js"), "utf8"), ctx);
  const send = (events) => JSON.parse(JSON.stringify(ctx.dashlinkModule.onEvent(events).filter((a) => a.type === "frames")));
  const bike = { gateway: "192.168.1.1", broadcast: "192.168.1.255", ssid: "RE_X" };
  assert.deepEqual(send([{ type: "start", bike, settings: { fps: 6, bitrate: 0 } }]), []);
  // Acceptation de l'écran (07:01 = 01) : appairé, images demandées avec les réglages du départ.
  const accept = Uint8Array.from(Buffer.from("0016000200000000020100054b314720000701000101", "hex"));
  assert.deepEqual(send([{ type: "recv", channel: "rx", data: accept }]).map((a) => [a.fps, a.bitrate ?? null]), [[6, null]]);
  assert.deepEqual(send([{ type: "settings", settings: { fps: 10, bitrate: 500000 } }]).map((a) => [a.fps, a.bitrate ?? null]), [[10, 500000]]);
  assert.deepEqual(send([{ type: "settings", settings: { fps: 10, bitrate: 500000 } }]), [], "rien de neuf : pas de nouvelle demande");
});

test("onglet de l'écran (screen.brand) : mêmes règles que l'appli", () => {
  const dir = fs.mkdtempSync(path.join(tmp, "brand-"));
  fs.writeFileSync(path.join(dir, "m.js"), "globalThis.dashlinkModule = { onEvent: () => [] };");
  const put = (brand) => fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ api: 2, id: "a.b.c", name: "Kove (ThinkerRide)", version: "1.0.0", author: "a",
    screen: { main: "m.js", wifi: { tcp: [17818] }, ...(brand === undefined ? {} : { brand }) } }));
  put(undefined); assert.match(run("check", dir), /Onglet dans Moto › Écran de la moto : « Kove »/);
  put("CFMoto 800"); assert.match(run("check", dir), /« CFMoto 800 »/);
  for (const b of ["⭐ KOVE", "Treize lettres", "BMW", "royal enfield"]) { put(b); assert.throws(() => run("check", dir), undefined, b); }
});
