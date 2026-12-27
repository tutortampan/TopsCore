// Five Server configuration — auto-opens Tutor's Room & Desk + Lobby (4) on Go Live
module.exports = {
  port: 5500,
  host: '0.0.0.0',
  open: [
    'room.html?autologin=1',
    'phone-preview.html?group=desk-lobby',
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
