// On-demand Waiting Room monitor & pairing helper for Tutor Desk (zero idle WebSocket)
export async function connectDeskWaitingPool({ sb, testId, onSync }) {
  if (!sb || !testId) return null;
  const ch = sb.channel(`exam_pool_${testId}`, {
    config: { broadcast: { self: false }, presence: { key: 'tutor_desk' } }
  });
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState();
    const uniq = new Map();
    Object.values(st).forEach(arr => {
      (arr || []).forEach(p => {
        if (p?.id && p.id !== 'tutor_desk') uniq.set(p.id, p);
      });
    });
    if (typeof onSync === 'function') onSync(Array.from(uniq.values()));
  }).subscribe();

  return {
    channel: ch,
    async assignRooms(rooms) {
      await ch.send({ type: 'broadcast', event: 'pool_msg', payload: { type: 'pool_assigned', rooms } });
    },
    async close() {
      try { await ch.unsubscribe(); } catch (_) {}
    }
  };
}

// Cross-device Exam Session Broadcast (HP Desk <-> Laptop Room, 0 DB polling)
export function connectExamSessionBroadcast({ sb, classId, onUpdate }) {
  if (!sb || !classId) return null;
  const ch = sb.channel(`exam_session_sync_${classId}`, {
    config: { broadcast: { self: false } }
  });
  ch.on('broadcast', { event: 'session_sync' }, ({ payload }) => {
    if (typeof onUpdate === 'function') onUpdate(payload || {});
  }).subscribe();
  return {
    async notify(payload = {}) {
      try {
        await ch.send({ type: 'broadcast', event: 'session_sync', payload: { classId, ts: Date.now(), ...payload } });
      } catch (_) {}
    },
    async close() {
      try { await ch.unsubscribe(); } catch (_) {}
    }
  };
}
