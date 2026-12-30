import { cleanPhone } from './phone.js';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import QRCode from 'qrcode';

const silentLogger = {
  level: 'silent',
  trace() {}, debug() {}, info() {}, warn() {}, error() {}, fatal() {},
  child() { return silentLogger; },
};

const LINK_MS = 3 * 60e3, LINKS = 5;   // how long a sign-in QR lives; how many may be open at once
const latest = () => fetchLatestBaileysVersion().catch(() => ({ version: [2, 3000, 1015901307] }));

/** open: makes a socket (tests give their own) */
export function createWhatsApp(authDir, log, open = makeWASocket) {
  let sock = null;
  let status = 'disconnected';
  let qrDataUrl = null;
  let phone = null;
  let lastError = null;
  let connecting = false;

  const toJid = raw => {
    const digits = (cleanPhone(raw) || String(raw || '')).replace(/[^\d]/g, '');
    return digits.length >= 7 ? `${digits}@s.whatsapp.net` : null;
  };

  // a phone has been linked once, even if the connection is down at this moment
  const isLinked = () => {
    try { return Boolean(JSON.parse(fs.readFileSync(path.join(authDir, 'creds.json'), 'utf8')).me); } catch { return false; }
  };

  async function connect() {
    if (connecting || sock) return getStatus();   // one socket at a time: a second one would replace the QR being scanned
    connecting = true;
    lastError = null;
    try {
      fs.mkdirSync(authDir, { recursive: true });
      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const { version } = await latest();

      const mine = sock = open({
        version,
        auth: state,
        logger: silentLogger,
        printQRInTerminal: false,
        browser: ['Tasker', 'Chrome', '1.0'],
      });

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('connection.update', async (update) => {
        if (mine !== sock) return;   // an old socket, already replaced or unlinked
        const { connection, lastDisconnect, qr } = update;
        if (qr) {
          status = 'qr';
          const url = await QRCode.toDataURL(qr, { width: 260, margin: 1 }).catch(() => null);
          if (mine === sock && status === 'qr') qrDataUrl = url;
        }
        if (connection === 'open') {
          status = 'connected';
          qrDataUrl = null;
          phone = sock?.user?.id?.split(':')[0] || null;
          log?.info({ phone }, 'WhatsApp connected');
        }
        if (connection === 'close') {
          const code = lastDisconnect?.error?.output?.statusCode;
          const loggedOut = code === DisconnectReason.loggedOut;
          status = 'disconnected';
          qrDataUrl = null;
          phone = null;
          sock = null;
          if (loggedOut) {
            fs.rmSync(authDir, { recursive: true, force: true });
            lastError = 'WhatsApp sessiyası bağlandı. Yenidən QR oxudun.';
          } else {
            lastError = lastDisconnect?.error?.message || null;
            setTimeout(() => connect().catch(() => {}), 4000);
          }
        }
      });
    } catch (e) {
      lastError = e.message;
      status = 'disconnected';
    } finally {
      connecting = false;
    }
    return getStatus();
  }

  async function disconnect() {
    const old = sock;
    sock = null;
    try { await old?.logout(); } catch { try { old?.end(); } catch {} }
    status = 'disconnected';
    qrDataUrl = null;
    phone = null;
    lastError = null;
    fs.rmSync(authDir, { recursive: true, force: true });
    return getStatus();
  }

  // Signing in with the QR, for an owner while no code can be sent. The QR is shown to somebody who only typed a number, so
  // scanning it is worth nothing unless the phone that scans has that very number: with another phone linked, whoever did it
  // could read the codes of everybody. It is therefore made apart from the real link and takes its place only when the numbers match.
  const links = new Map();
  function linkAs(wanted) {
    if (links.size >= LINKS) return null;
    const id = randomBytes(32).toString('base64url'), dir = `${authDir}-link-${randomBytes(6).toString('hex')}`;
    const a = { phone: wanted, state: 'starting', qr: null };
    let mine = null;
    const end = (state, keep = false) => {
      if (a.over) return;
      a.over = true; a.state = state; a.qr = null;
      clearTimeout(timer);
      try { mine?.end(); } catch {}
      if (!keep) fs.rmSync(dir, { recursive: true, force: true });
      setTimeout(() => links.delete(id), 60e3).unref?.();   // the page asks once more to hear how it went
    };
    const timer = setTimeout(() => end('expired'), LINK_MS);
    timer.unref?.();
    const start = async () => {
      const { state, saveCreds } = await useMultiFileAuthState(dir);
      const { version } = await latest();
      if (a.over) return;
      const s = mine = open({ version, auth: state, logger: silentLogger, printQRInTerminal: false, browser: ['Tasker', 'Chrome', '1.0'] });
      s.ev.on('creds.update', () => { if (!a.over) return saveCreds(); });
      s.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
        if (s !== mine || a.over) return;
        if (qr) {
          const url = await QRCode.toDataURL(qr, { width: 260, margin: 1 }).catch(() => null);
          if (s === mine && !a.over && url) { a.qr = url; a.state = 'qr'; }
        }
        if (connection === 'open') {
          const linked = cleanPhone('+' + String(s.user?.id || '').split(/[:@]/)[0]);
          if (!linked || linked !== wanted) {
            mine = null;
            end('wrong');
            await Promise.resolve(s.logout()).catch(() => {});   // off the list of devices of that phone
            return;
          }
          await saveCreds();
          end('starting', true);
          await adopt(dir).catch(e => log?.warn?.(`WhatsApp link: ${e.message}`));
          a.state = 'done';   // only now, so that the app does not ask to link WhatsApp once more
        }
        if (connection === 'close') {
          a.qr = null; a.state = 'starting';
          if (lastDisconnect?.error?.output?.statusCode === DisconnectReason.loggedOut) return end('expired');
          setTimeout(() => { if (!a.over) start().catch(() => end('expired')); }, 500);   // after a scan WhatsApp wants a new connection; an unused QR gets a fresh one
        }
      });
    };
    links.set(id, a);
    start().catch(() => end('expired'));
    return id;
  }
  /** the link made while signing in becomes the link of the system, unless that has come back in the meantime */
  async function adopt(dir) {
    await new Promise(r => setTimeout(r, 300));
    for (let i = 0; connecting && i < 100; i++) await new Promise(r => setTimeout(r, 100));
    if (status === 'connected') return fs.rmSync(dir, { recursive: true, force: true });
    const old = sock;
    sock = null;
    try { old?.end(); } catch {}
    fs.rmSync(authDir, { recursive: true, force: true });
    fs.renameSync(dir, authDir);
    await connect();
  }
  const linkState = id => links.get(id) || null;
  const forgetLink = id => links.delete(id);
  /** a link that is only being picked up again (the server just started) gets a moment */
  async function ready(ms = 5000) {
    for (const until = Date.now() + ms; status !== 'connected' && isLinked() && Date.now() < until;) await new Promise(r => setTimeout(r, 200));
    return status === 'connected';
  }

  async function sendText(rawPhone, text) {
    if (status !== 'connected' || !sock) return false;
    const jid = toJid(rawPhone);
    if (!jid) return false;
    await sock.sendMessage(jid, { text: String(text || '') });
    return true;
  }

  async function sendDocument(rawPhone, buffer, fileName, caption = '', mimetype = '') {
    if (status !== 'connected' || !sock) return false;
    const jid = toJid(rawPhone);
    if (!jid) return false;
    const name = String(fileName || 'report.txt');
    const mime = mimetype || (name.endsWith('.pdf') ? 'application/pdf' : 'text/plain; charset=utf-8');
    await sock.sendMessage(jid, {
      document: buffer,
      mimetype: mime,
      fileName: name,
      ...(caption ? { caption } : {}),
    });
    return true;
  }

  function getStatus() {
    return { status, linked: status === 'connected' || isLinked(), qr_data_url: qrDataUrl, phone, last_error: lastError };
  }

  // sign-in QRs that were open when the server stopped
  try { for (const f of fs.readdirSync(path.dirname(authDir))) if (f.startsWith(path.basename(authDir) + '-link-')) fs.rmSync(path.join(path.dirname(authDir), f), { recursive: true, force: true }); } catch {}
  // Auto-reconnect on boot if a previous session exists
  if (fs.existsSync(path.join(authDir, 'creds.json'))) {
    connect().catch(() => {});
  }

  return { linkAs, linkState, forgetLink, ready, connect, disconnect, sendText, sendDocument, getStatus };
}
