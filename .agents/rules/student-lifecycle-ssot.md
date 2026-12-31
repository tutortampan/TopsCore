---
trigger: model_decision
description: Invariants for TopsCore student lifecycle transitions (repeat deactivation to Alumni, Alumni vs Withdrawn classification, and unified single-program #alumni topbar tabs).
---

# Student Lifecycle & Alumni SSOT

1. **Repeat Student Deactivation Reverts to Original-Batch Alumni**:
   When a student with `is_repeat = true` and a non-null `original_batch_id` is set to `INACTIVE` (single inline edit or bulk deactivate in `js/admin/student-management.js`), do NOT leave them `INACTIVE` in the current batch. Automatically revert them to:
   - `batch_id = original_batch_id`
   - `level_id = Alumni` (`level_number = 99`)
   - `program_status = 'ALUMNI'`
   - `is_active = true`
   - `is_repeat = false`

2. **Alumni vs. Withdrawn Classification (`isStudentWithdrawn`)**:
   An `ALUMNI` record belongs in **Alumni (`Students`)** if **either** condition is met:
   - Complete Final Exam scores: `examiner_total > 0 && tutor_total > 0`, **OR**
   - Certificate issued: non-empty `certificate_nis` or `finalExam.status === 'ISSUED'`.
   Only records missing **both** belong in **Withdrawn**.

3. **Unified Single-Program `#alumni` Topbar Tabs**:
   For single-program institutions (`relevantPrograms.length <= 1`, e.g., `CEC` / `Camp`), `#alumni` MUST render the same topbar tab set (`Students | Grade | Attendance | Final Exam | Certificate | Withdrawn`) whether viewing `All Graduating Batches` or a specific batch—never duplicate `<Program>` and `All Alumni` tabs. Multi-program institutions (`TOP`) keep program filter tabs when viewing `All Graduating Batches`.

4. **Safe Student Duplicate Merge & Soft-Delete Protocol**:
   When merging or cleaning duplicate student records, **never hard-delete** a student row:
   - Query every FK referencing `students.id` via `information_schema.table_constraints` and check row counts for both source and target UUIDs across all referencing tables (`attempts`, `student_academic_assessments`, `student_final_examinations`, `student_projects`, etc.).
   - For `student_academic_assessments`, compare `(step_level, subject_code, assessment_key)` between duplicate and canonical records before mutating so zero unique scores are lost.
   - Keep the canonical record with the most complete profile/NIS/assessments; soft-delete duplicates strictly via `is_active = false, program_status = 'INACTIVE', deleted_at = NOW(), updated_at = NOW()`.
