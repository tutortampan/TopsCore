/**
 * open_live_views.mjs
 * Opens all TopsCore portals on local Live Server (localhost:5500):
 *   1. room.html (Desktop Admin / Tutor's Room)
 *   2. phone-preview.html?group=room (Mobile Tutor's Room: TOP & CEC Light + Dark)
 *   3. phone-preview.html?group=desk (Mobile Tutor Desk: TOP & CEC Light + Dark)
 *   4. phone-preview.html?group=lobby (Mobile Student Lobby: TOP & CEC Light + Dark)
 */

import { spawn, exec } from 'node:child_process';
import net from 'node:net';

const PORT = 5500;
const BASE_URL = `http://localhost:${PORT}`;
const TARGET_PAGES = [
  'room.html',
  'phone-preview.html?group=room',
  'phone-preview.html?group=desk',
  'phone-preview.html?group=lobby'
];

function isPortOpen(port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(500);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => { socket.destroy(); resolve(false); });
    socket.connect(port, '127.0.0.1');
  });
}

function openUrlInBrowser(url) {
  if (process.platform === 'win32') {
    exec(`cmd /c start "" "${url}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${url}"`);
  } else {
    exec(`xdg-open "${url}"`);
  }
}

async function main() {
  const alreadyRunning = await isPortOpen(PORT);
  if (!alreadyRunning) {
    console.log(`[live:all] Starting local server on ${BASE_URL}...`);
    const srv = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['serve', '.', '-p', String(PORT)], {
      detached: true,
      stdio: 'ignore',
      shell: true
    });
    srv.unref();
    // Wait up to 4s for port to listen
    for (let i = 0; i < 16; i++) {
      await new Promise(r => setTimeout(r, 250));
      if (await isPortOpen(PORT)) break;
    }
  } else {
    console.log(`[live:all] Live Server already listening on ${BASE_URL}.`);
  }

  for (const page of TARGET_PAGES) {
    const fullUrl = `${BASE_URL}/${page}`;
    console.log(`[live:all] Opening ${fullUrl}`);
    openUrlInBrowser(fullUrl);
    await new Promise(r => setTimeout(r, 250));
  }
  console.log('[live:all] All 5 portals launched.');
}

main();
