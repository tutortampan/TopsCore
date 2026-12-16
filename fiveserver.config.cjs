// Five Server configuration — auto-opens all 5 TopsCore portals on Go Live
module.exports = {
  port: 5500,
  host: '0.0.0.0',
  open: [
    'room.html',
    'top-desk.html',
    'cec-desk.html',
    'top-gate.html',
    'cec-gate.html',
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
