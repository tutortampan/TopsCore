// Five Server configuration — auto-opens all 5 TopsCore portals on Go Live
module.exports = {
  port: 5500,
  host: '0.0.0.0',
  open: [
    'room.html',
    'phone-preview.html?page=top-desk.html',
    'phone-preview.html?page=cec-desk.html',
    'phone-preview.html?page=top-gate.html',
    'phone-preview.html?page=cec-gate.html',
  ],
  highlight: true,
  openTerminal: false,
  ignore: [
    'docs/**',
    'scripts/**',
    'supabase/**',
    'node_modules/**',
    '*.json',
    '*.md',
  ],
};
