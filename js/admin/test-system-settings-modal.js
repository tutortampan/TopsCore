// TOPS CORE — Test System Settings Modal (Phase 306 -> Unified Vocabulary & Storytelling System Proxy)
import { openAutoGenerateModal } from './auto-gen-modal.js?v=20261231_v734';
import { openStorytellingSystemModal } from './storytelling-system-modal.js?v=20261231_v734';

export async function openTestSystemSettingsModal(options = {}) {
  const {
    classId = null,
    className = 'Vocabulary Class',
    onComplete = null
  } = options;

  if (/story/i.test(String(className || ''))) {
    return openStorytellingSystemModal({ classId, className, onComplete });
  }

  return openAutoGenerateModal({
    explicitClassId: classId,
    className,
    onComplete
  });
}
