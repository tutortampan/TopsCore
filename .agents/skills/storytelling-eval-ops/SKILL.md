---
name: storytelling-eval-ops
description: >-
  Operational workflow for TopsCore Storytelling audio evaluation (16 kbps Opus + intonation/anti-cheat), safe batch re-evaluation of historical attempts, and Google Drive audio/photo folder hygiene. Use when auditing Storytelling scores, analyzing Drive audio recordings, or debugging GAS folder duplication.
---

# Storytelling Evaluation & Drive Audio Operations

> **Execution Standard — "Leave no stone unturned":** Audit setiap perekaman audio, varian penilaian/attempt, diff skor sebelum–sesudah, dan pembersihan folder Google Drive secara **teliti, presisi, hati-hati, cepat, cermat, tepat, dan akurat** — pastikan nol skor terhapus salah, nol duplikasi folder, dan nol anomali terlewat.

## 1. Audio Capture & Intonation Analysis (`js/test.js` + `speech-evaluation`)
- Record compressed Opus audio at `audioBitsPerSecond: 16000` (`~60 KB / 30s`, `~360 KB / 3m`) on both Android and Desktop.
- Always invoke `speech-evaluation` (`mode: 'quick_check'`) whenever `audioPayload?.base64` exists—even if browser STT already produced text—passing existing text only as a hint without overwriting valid transcripts.
- Evaluate **intonation** (pitch variation, stress, rhythm vs monotone reading) and penalize **repetitive looping** or **bullet-point reading**.

## 2. Safe Batch Re-Evaluation Protocol
1. Query only the best/latest submitted attempt per `(student, test)` where `forgiven_reason IS NULL` (`MANUAL_OVERRIDE` excluded).
2. Run `speech-evaluation` (`mode: 'monologue'`) and apply proportional `compQ / totQ` scaling.
3. Audit diffs before/after:
   - Restore and list any `old_score > 0 && new_score === 0` rows (`[Audio Recorded]` placeholders, `"[]"` Dialogue rows, or `< 30`-word legacy tasks).
   - Flag `|diff| > 25` anomalies on legacy tasks and evaluate from answered questions only so prerequisites remain intact.

## 3. Google Drive Audio & Folder Hygiene (`scripts/gas/Code.js` + `gdrive` CLI)
- **Prefix Normalization**: Always strip duplicate `CEC ` / `TOP ` institution prefixes from `program` and `batch` in `ensureBatchFolderAndPhotos_()`, `js/test.js`, and `js/dialogue-room.js` to prevent `CEC CEC Camp` duplicates.
- **Drive API Rate-Limit Pacing**: Space `gdrive` CLI `mv`/`ls` loops by `500–600 ms` (`Start-Sleep -Milliseconds 600`) to avoid `userRateLimitExceeded` / `403 rateLimitExceeded`.
- **Single-Account Check**: Verify active `gdrive` sign-in before batch operations; never hammer Drive with recursive `tree` on huge folders when targeted `ls`/`search` suffices.

## 4. Dialogue vs. Monologue Exam Payload Contract
- **Dialogue exams** (e.g., `CMP-2STT-A-EXAM`, `B-EXAM`, `C-EXAM`) store their prompts in `payload.topic_options` (each with `guided_questions`) and `payload.guided_questions` — **do NOT** treat `payload.questions = []` / `0` as missing or overwrite them with Monologue `questions`.
- **Monologue exams** (e.g., `CMP-2STT-D-EXAM`) store sequential topics in `payload.questions`.
