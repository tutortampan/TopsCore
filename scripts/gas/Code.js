/**
 * TopsCore LMS — Google Drive & Google Sheets Master Setup + Web App API
 * Architecture v2 (Institution -> Program -> Batch Folders + 2-Tier Super/Sub Headers)
 */

const TOPSCORE_FOLDER_NAME = 'TopsCore Database';

const LIGHT_THEME = {
  HEADER_BG: '#1e293b',
  HEADER_TEXT: '#f8fafc',
  SUBHEADER_BG: '#334155',
  SUBHEADER_TEXT: '#f8fafc',
  ROW_EVEN: '#ffffff',
  ROW_ODD: '#f1f5f9',
  PILLAR_A: '#ef4444', // Admin / Attendance / Schedule / English Area (Grade E Red Wine)
  PILLAR_B: '#facc15', // Batch / Students / Batches (Grade C Honey)
  PILLAR_C: '#22c55e', // Class / Grades / Vocab (Grade A Jade Tea)
  PILLAR_D: '#c084fc'  // Data / Tutors / Audit (Ube Latte / Taro Milk)
};

// ============================================================
// 2-TIER HEADER DEFINITIONS (Row 1 = Super Header, Row 2 = Sub Header)
// ============================================================

function colLetter_(oneBasedIdx) {
  let n = Number(oneBasedIdx || 1);
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s || 'A';
}

function colLetterOf_(keys, key) {
  const idx = Array.isArray(keys) ? keys.indexOf(key) : -1;
  return colLetter_(idx >= 0 ? idx + 1 : 1);
}

function getMasterTabDefinitions() {
  return [
    {
      name: 'Batches',
      color: LIGHT_THEME.PILLAR_B,
      freezeRows: 2,
      freezeCols: 5,
      hiddenCols: [1], // id
      superGroups: [
        { label: 'BATCH IDENTITY', span: 5 },
        { label: 'STATUS & ACCESS', span: 4 }
      ],
      headers: [
        'id', 'Institution', 'Program', 'Current Level', 'Batch',
        'Students', 'Status', 'Folder Link', 'Spreadsheet Link'
      ],
      keys: [
        'id', 'institution', 'program', 'current_level', 'batch',
        'students', 'status', 'folder_url', 'sheet_url'
      ]
    },
    {
      name: 'Tutors',
      color: LIGHT_THEME.PILLAR_D,
      freezeRows: 2,
      freezeCols: 5,
      hiddenCols: [1], // id
      superGroups: [
        { label: 'TUTOR IDENTITY', span: 5 },
        { label: 'DEMOGRAPHIC & PROFILE', span: 4 },
        { label: 'STATUS & MEDIA', span: 2 }
      ],
      headers: [
        'id', 'Code', 'Photo', 'Full Name', 'Nickname',
        'Gender', 'DOB', 'Age', 'Specialty',
        'Status', 'Photo URL'
      ],
      keys: [
        'id', 'code', 'photo_preview', 'full_name', 'nickname',
        'gender', 'birth_date', 'age', 'specialty',
        'status', 'photo_url'
      ]
    },
    {
      name: 'Schedule & Venue',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 2,
      freezeCols: 4,
      hiddenCols: [1], // id
      superGroups: [
        { label: 'CLASS IDENTITY', span: 4 },
        { label: 'SCHEDULE & VENUE', span: 6 },
        { label: 'METRICS', span: 2 },
        { label: 'STATUS & MODE', span: 2 },
        { label: 'THRESHOLDS', span: 3 }
      ],
      headers: [
        'id', 'Level', 'Code', 'Class Name',
        'Day', 'Start', 'End', 'Duration', 'Room', 'Tutor',
        'Students', 'Rate', 'Status', 'Mode', 'Passing Score (%)', 'Max Points', 'Min Points'
      ],
      keys: [
        'id', 'level', 'code', 'class_name',
        'day', 'start_time', 'end_time', 'duration', 'room', 'tutor',
        'students', 'rate', 'status', 'mode', 'passing_score', 'max_points', 'min_points'
      ]
    },
    {
      name: 'Audit',
      color: LIGHT_THEME.PILLAR_D,
      freezeRows: 2,
      freezeCols: 0,
      hiddenCols: [],
      superGroups: [
        { label: 'SYSTEM AUDIT LOG', span: 5 }
      ],
      headers: ['Timestamp', 'Actor', 'Action', 'Target', 'Summary'],
      keys: ['timestamp', 'actor', 'action', 'target', 'summary']
    }
  ];
}

function getBatchTabDefinitions(isCec) {
  const days = [];
  const dayKeys = [];
  for (let d = 1; d <= 24; d++) {
    const lbl = 'Day ' + (d < 10 ? '0' + d : String(d));
    const k = 'D' + (d < 10 ? '0' + d : String(d));
    days.push(lbl);
    dayKeys.push(k);
  }

  const tabs = [
    {
      name: 'Students',
      color: LIGHT_THEME.PILLAR_B,
      freezeRows: 2,
      freezeCols: 10,
      hiddenCols: [1, 30, 31, 32, 33], // id, pin_hash, created_at, updated_at, deleted_at
      superGroups: [
        { label: 'IDENTITY', span: 7 },
        { label: 'PHOTO & NAME', span: 3 },
        { label: 'PHOTO METADATA', span: 3 },
        { label: 'PERSONAL PROFILE', span: 5 },
        { label: 'ADDRESS', span: 4 },
        { label: 'GUARDIAN & CONTACT', span: 3 },
        { label: 'ENROLLMENT STATUS', span: 8 }
      ],
      headers: [
        'id', 'NIS', 'Institution', 'Program', 'Level', 'Batch', 'Joined Date',
        'Photo', 'Full Name', 'Nickname', 'Photo URL', 'Photo Filename', 'Photo Status', 'Gender', 'Birth Place', 'Birth Date', 'Age', 'Education',
        'Village', 'District', 'Regency', 'Province',
        'Phone', 'Parent Name', 'Parent Phone',
        'Active', 'Status', 'Repeat', 'Original Batch', 'pin_hash', 'created_at', 'updated_at', 'deleted_at'
      ],
      keys: [
        'id', 'nis', 'institution', 'program', 'level', 'batch', 'batch_joined_at',
        'photo_preview', 'name', 'nickname', 'photo_url', 'photo_filename', 'photo_status', 'gender', 'birth_place', 'birth_date', 'age', 'education',
        'village', 'district', 'city', 'province',
        'phone', 'parent_name', 'parent_phone',
        'is_active', 'program_status', 'is_repeat', 'original_batch', 'pin_hash', 'created_at', 'updated_at', 'deleted_at'
      ]
    },
    {
      name: 'Daily Attendance',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 2,
      freezeCols: 7,
      hiddenCols: [1, 2],
      superGroups: [
        { label: 'STUDENT & CLASS', span: 7 },
        { label: 'MEETING ATTENDANCE', span: 20 },
        { label: 'SUMMARY', span: 5 }
      ],
      headers: [
        'id', 'student_id', 'Level', 'Batch', 'Student Name', 'Class Name', 'Tutor',
        ...days,
        'Present', 'Excused', 'Sick', 'Absent', 'Rate'
      ],
      keys: [
        'id', 'student_id', 'Level', 'Batch', 'Student Name', 'Class Name', 'Tutor',
        ...dayKeys,
        'P', 'E', 'S', 'A', 'Rate'
      ]
    },
    {
      name: 'Recap Attendance',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 2,
      freezeCols: 4,
      hiddenCols: [1],
      superGroups: [
        { label: 'STUDENT', span: 4 },
        { label: 'WEEKLY ATTENDANCE', span: 4 },
        { label: 'CLASS ATTENDANCE RATE', span: 5 },
        { label: 'TOTAL SUMMARY', span: 5 }
      ],
      headers: [
        'student_id', 'Level', 'Batch', 'Student Name',
        'Week 1', 'Week 2', 'Week 3', 'Week 4',
        'Vocabulary Rate', 'Storytelling Rate', 'Grammar Rate', 'Speaking Rate',
        isCec ? 'Basic / GFS / Pron Rate' : 'Program Rate',
        'Present', 'Excused', 'Sick', 'Absent', 'Overall Rate'
      ]
    },
    {
      name: 'English Area',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 2,
      freezeCols: 5,
      hiddenCols: [1, 2],
      superGroups: [
        { label: 'STUDENT', span: 5 },
        { label: 'DISCIPLINE LEDGER', span: 9 }
      ],
      headers: [
        'id', 'student_id', 'Level', 'Batch', 'Student Name',
        'Date', 'Room', 'Tutor', 'Word Count', 'Fine Amount', 'Paid Amount', 'Debt', 'Payment Method', 'Paid At'
      ]
    }
  ];

  if (isCec) {
    tabs.push(
      {
        name: '1st Step Grades',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 2,
        freezeCols: 4,
        hiddenCols: [1],
        superGroups: [
          { label: 'STUDENT', span: 4 },
          { label: 'PLACEMENT', span: 3 },
          { label: 'VOCABULARY', span: 7 },
          { label: 'STORYTELLING', span: 6 },
          { label: 'GRAMMAR', span: 4 },
          { label: 'SPEAKING', span: 4 },
          { label: 'BASIC ENGLISH', span: 4 },
          { label: 'STEP 1 SUMMARY', span: 3 }
        ],
        headers: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'Interview', 'Vocab', 'Grammar',
          'EXP-1', 'EXP-2', 'EXP-3', 'EXP-4', 'Exam', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'EXP-3', 'EXP-4', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'Avg', 'Grade', 'Predicate'
        ],
        keys: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'PT Interview', 'PT Vocab', 'PT Grammar',
          'Vocab Week 1', 'Vocab Week 2', 'Vocab Week 3', 'Vocab Week 4', 'Vocab Exam', 'Vocab Score', 'Vocab Grade',
          'Story EX-1', 'Story EX-2', 'Story EX-3', 'Story EX-4', 'Story Score', 'Story Grade',
          'Grammar EX-1', 'Grammar EX-2', 'Grammar Score', 'Grammar Grade',
          'Speaking EX-1', 'Speaking EX-2', 'Speaking Score', 'Speaking Grade',
          'Basic EX-1', 'Basic EX-2', 'Basic Score', 'Basic Grade',
          'Step 1 Avg', 'Step 1 Grade', 'Step 1 Predicate'
        ]
      },
      {
        name: '2nd Step Grades',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 2,
        freezeCols: 4,
        hiddenCols: [1],
        superGroups: [
          { label: 'STUDENT', span: 4 },
          { label: 'PLACEMENT', span: 1 },
          { label: 'VOCABULARY', span: 7 },
          { label: 'STORYTELLING', span: 6 },
          { label: 'GRAMMAR', span: 4 },
          { label: 'SPEAKING', span: 4 },
          { label: 'GRAMMAR FOR SPEAKING', span: 4 },
          { label: 'STEP 2 SUMMARY', span: 3 }
        ],
        headers: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'Step 2',
          'EXP-1', 'EXP-2', 'EXP-3', 'EXP-4', 'Exam', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'EXP-3', 'EXP-4', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'Avg', 'Grade', 'Predicate'
        ],
        keys: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'PT Step 2',
          'Vocab Week 1', 'Vocab Week 2', 'Vocab Week 3', 'Vocab Week 4', 'Vocab Exam', 'Vocab Score', 'Vocab Grade',
          'Story EX-1', 'Story EX-2', 'Story EX-3', 'Story EX-4', 'Story Score', 'Story Grade',
          'Grammar EX-1', 'Grammar EX-2', 'Grammar Score', 'Grammar Grade',
          'Speaking EX-1', 'Speaking EX-2', 'Speaking Score', 'Speaking Grade',
          'GFS EX-1', 'GFS EX-2', 'GFS Score', 'GFS Grade',
          'Step 2 Avg', 'Step 2 Grade', 'Step 2 Predicate'
        ]
      },
      {
        name: '3rd Step Grades',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 2,
        freezeCols: 4,
        hiddenCols: [1],
        superGroups: [
          { label: 'STUDENT', span: 4 },
          { label: 'VOCABULARY', span: 7 },
          { label: 'STORYTELLING', span: 6 },
          { label: 'GRAMMAR', span: 4 },
          { label: 'SPEAKING', span: 4 },
          { label: 'PRONUNCIATION', span: 4 },
          { label: 'STEP 3 SUMMARY', span: 3 }
        ],
        headers: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'EXP-1', 'EXP-2', 'EXP-3', 'EXP-4', 'Exam', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'EXP-3', 'EXP-4', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'EXP-1', 'EXP-2', 'Score', 'Grade',
          'Avg', 'Grade', 'Predicate'
        ],
        keys: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'Vocab Week 1', 'Vocab Week 2', 'Vocab Week 3', 'Vocab Week 4', 'Vocab Exam', 'Vocab Score', 'Vocab Grade',
          'Story EX-1', 'Story EX-2', 'Story EX-3', 'Story EX-4', 'Story Score', 'Story Grade',
          'Grammar EX-1', 'Grammar EX-2', 'Grammar Score', 'Grammar Grade',
          'Speaking EX-1', 'Speaking EX-2', 'Speaking Score', 'Speaking Grade',
          'Pronunciation EX-1', 'Pronunciation EX-2', 'Pronunciation Score', 'Pronunciation Grade',
          'Step 3 Avg', 'Step 3 Grade', 'Step 3 Predicate'
        ]
      },
      {
        name: 'Final Evaluation',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 2,
        freezeCols: 4,
        hiddenCols: [1],
        superGroups: [
          { label: 'STUDENT', span: 4 },
          { label: 'PART 1: FINAL EXAM', span: 6 },
          { label: 'PART 2: FINAL PRACTICE', span: 6 },
          { label: 'FINAL RESULT & CERTIFICATE', span: 5 }
        ],
        headers: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'Fluency (25)', 'Pronunciation (25)', 'Idea / Content (25)', 'Grammar (25)', 'Score', 'Grade',
          'Fluency (25)', 'Pronunciation (25)', 'Grammar (25)', 'Comprehension (25)', 'Score', 'Grade',
          'Final Avg', 'Final Grade', 'Status', 'Certificate Predicate', 'Certificate No'
        ],
        keys: [
          'student_id', 'Level', 'Batch', 'Student Name',
          'P1 Fluency (25)', 'P1 Pronunciation (25)', 'P1 Idea/Content (25)', 'P1 Grammar (25)', 'Final Exam Score', 'Final Exam Grade',
          'P2 Fluency (25)', 'P2 Pronunciation (25)', 'P2 Grammar (25)', 'P2 Comprehension (25)', 'Final Practice Score', 'Final Practice Grade',
          'Final Average', 'Final Grade', 'Status', 'Certificate Predicate', 'Certificate No'
        ]
      }
    );
  } else {
    tabs.push({
      name: 'Grades',
      color: LIGHT_THEME.PILLAR_C,
      freezeRows: 2,
      freezeCols: 5,
      hiddenCols: [1],
      superGroups: [
        { label: 'STUDENT', span: 5 },
        { label: 'VOCABULARY', span: 2 },
        { label: 'GRAMMAR', span: 2 },
        { label: 'SPEAKING', span: 2 },
        { label: 'PRACTICE', span: 2 },
        { label: 'FINAL RESULT & CERTIFICATE', span: 5 }
      ],
      headers: [
        'student_id', 'Program', 'Level', 'Batch', 'Student Name',
        'Score', 'Grade',
        'Score', 'Grade',
        'Score', 'Grade',
        'Score', 'Grade',
        'Final Avg', 'Final Grade', 'Status', 'Certificate Predicate', 'Certificate No'
      ],
      keys: [
        'student_id', 'Program', 'Level', 'Batch', 'Student Name',
        'Vocab Score', 'Vocab Grade',
        'Grammar Score', 'Grammar Grade',
        'Speaking Score', 'Speaking Grade',
        'Practice Score', 'Practice Grade',
        'Final Average', 'Final Grade', 'Status', 'Certificate Predicate', 'Certificate No'
      ]
    });
  }

  tabs.push({
    name: 'Vocab Daily & Weekly',
    color: LIGHT_THEME.PILLAR_C,
    freezeRows: 2,
    freezeCols: 7,
    hiddenCols: [1, 2],
    superGroups: [
      { label: 'STUDENT & TOPIC', span: 7 },
      { label: 'WORDS (7x7 REPETITIONS)', span: 8 },
      { label: 'PHRASES (7x7 REPETITIONS)', span: 8 },
      { label: 'WEEKLY EXAM', span: 3 }
    ],
    headers: [
      'id', 'student_id', 'Level', 'Batch', 'Student Name', 'Week', 'Topic',
      'Rep 1', 'Rep 2', 'Rep 3', 'Rep 4', 'Rep 5', 'Rep 6', 'Rep 7', 'Passed',
      'Rep 1', 'Rep 2', 'Rep 3', 'Rep 4', 'Rep 5', 'Rep 6', 'Rep 7', 'Passed',
      'Words', 'Score', 'Grade'
    ],
    keys: [
      'id', 'student_id', 'Level', 'Batch', 'Student Name', 'Week', 'Topic',
      'Words R1', 'Words R2', 'Words R3', 'Words R4', 'Words R5', 'Words R6', 'Words R7', 'Words Passed',
      'Phrases R1', 'Phrases R2', 'Phrases R3', 'Phrases R4', 'Phrases R5', 'Phrases R6', 'Phrases R7', 'Phrases Passed',
      'Weekly Words', 'Weekly Score', 'Weekly Grade'
    ]
  });

  return tabs;
}

// ============================================================
// FOLDER & SPREADSHEET HELPERS
// ============================================================

function getOrCreateSubfolder_(parent, name) {
  const cleanName = String(name || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const it = parent.getFoldersByName(cleanName);
  return it.hasNext() ? it.next() : parent.createFolder(cleanName);
}

function getRootFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ROOT_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (_) {}
  }
  const it = DriveApp.getFoldersByName(TOPSCORE_FOLDER_NAME);
  const root = it.hasNext() ? it.next() : DriveApp.createFolder(TOPSCORE_FOLDER_NAME);
  props.setProperty('FOLDER_ROOT_ID', root.getId());
  return root;
}

function ensureBatchFolderAndPhotos_(inst, program, batch) {
  const instClean = String(inst || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const stripInstPrefix = s => clean(s).replace(new RegExp(`^${instClean}\\s+`, 'i'), '').trim();
  const progClean = stripInstPrefix(program || 'General') || 'General';
  const batchClean = stripInstPrefix(batch || 'General').replace(new RegExp(`^${progClean}\\s+`, 'i'), '').trim() || 'General';

  const progFolderName = `${instClean} ${progClean}`;
  const batchFolderName = `${progFolderName} ${batchClean}`;
  const photosFolderName = `${batchFolderName} Photos`;

  const root = getRootFolder_();
  const instFolder = getOrCreateSubfolder_(root, instClean);

  // Reuse & rename legacy short-named folder if present so no duplicate folders are created
  let progFolder = findSubfolder_(instFolder, progFolderName) || findSubfolder_(instFolder, progClean);
  if (progFolder) {
    if (progFolder.getName() !== progFolderName) progFolder.setName(progFolderName);
  } else {
    progFolder = instFolder.createFolder(progFolderName);
  }

  let batchFolder = findSubfolder_(progFolder, batchFolderName) || findSubfolder_(progFolder, batchClean);
  if (batchFolder) {
    if (batchFolder.getName() !== batchFolderName) batchFolder.setName(batchFolderName);
  } else {
    batchFolder = progFolder.createFolder(batchFolderName);
  }

  let photosFolder = findSubfolder_(batchFolder, photosFolderName) || findSubfolder_(batchFolder, 'Photos');
  if (photosFolder) {
    if (photosFolder.getName() !== photosFolderName) photosFolder.setName(photosFolderName);
  } else {
    photosFolder = batchFolder.createFolder(photosFolderName);
  }

  return { root, instFolder, progFolder, batchFolder, photosFolder };
}

function findSubfolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : null;
}

/**
 * Rename all existing Program, Batch, and Photos folders in-place to full hierarchical names
 */
function handleRenameHierarchyFolders_() {
  const root = getRootFolder_();
  const renamed = [];
  ['CEC', 'TOP'].forEach(instCode => {
    const instFolder = findSubfolder_(root, instCode);
    if (!instFolder) return;
    const progIt = instFolder.getFolders();
    while (progIt.hasNext()) {
      const pf = progIt.next();
      const oldProg = pf.getName();
      const newProg = oldProg.startsWith(instCode + ' ') ? oldProg : `${instCode} ${oldProg}`;
      if (oldProg !== newProg) {
        pf.setName(newProg);
        renamed.push(`${oldProg} -> ${newProg}`);
      }
      const batchIt = pf.getFolders();
      while (batchIt.hasNext()) {
        const bf = batchIt.next();
        const oldBatch = bf.getName();
        const newBatch = oldBatch.startsWith(newProg + ' ') ? oldBatch : `${newProg} ${oldBatch}`;
        if (oldBatch !== newBatch) {
          bf.setName(newBatch);
          renamed.push(`${oldBatch} -> ${newBatch}`);
        }
        const photoIt = bf.getFolders();
        while (photoIt.hasNext()) {
          const phf = photoIt.next();
          const oldPh = phf.getName();
          const newPh = `${newBatch} Photos`;
          if (oldPh !== newPh) {
            phf.setName(newPh);
            renamed.push(`${oldPh} -> ${newPh}`);
          }
        }
      }
    }
  });
  return { ok: true, count: renamed.length, renamed };
}

function migrate1stStepBasicColsIfNeeded_(sheet) {
  if (!sheet || sheet.getName() !== '1st Step Grades') return false;
  if (sheet.getLastRow() < 2 || sheet.getLastColumn() < 33) return false;
  const h29 = String(sheet.getRange(2, 29).getValue() || '').trim();
  const h30 = String(sheet.getRange(2, 30).getValue() || '').trim();
  const h31 = String(sheet.getRange(2, 31).getValue() || '').trim();
  if (h29 === 'Score' && h30 === 'Grade' && h31 === 'Avg') {
    sheet.setFrozenColumns(0);
    sheet.setFrozenRows(0);
    sheet.getRange(1, 1, 1, sheet.getMaxColumns()).breakApart();
    sheet.insertColumnsBefore(29, 2);
    const lastRow = sheet.getLastRow();
    if (lastRow >= 3) {
      const rng = sheet.getRange(3, 29, lastRow - 2, 4);
      const vals = rng.getValues();
      for (let i = 0; i < vals.length; i++) {
        const oldBasicScore = vals[i][2]; // shifted from col 29 to col 31
        vals[i][0] = oldBasicScore !== '' && oldBasicScore !== null ? oldBasicScore : ''; // Basic EX-1
        vals[i][1] = ''; // Basic EX-2
        vals[i][2] = ''; // Basic Score
        vals[i][3] = ''; // Basic Grade
      }
      rng.setValues(vals);
    }
    return true;
  }
  return false;
}

function apply2TierTabFormat_(ss, def) {
  let sheet = ss.getSheetByName(def.name);
  if (!sheet) sheet = ss.insertSheet(def.name);
  sheet.setTabColor(def.color);
  if (def.name === '1st Step Grades') {
    migrate1stStepBasicColsIfNeeded_(sheet);
  }

  const colCount = def.headers.length;
  // Expand columns if new sheet only has default 26 columns (Students=33, Grades=34)
  const maxCols = sheet.getMaxColumns();
  if (maxCols < colCount) {
    sheet.insertColumnsAfter(maxCols, colCount - maxCols);
  }
  // Reset frozen rows/cols BEFORE unmerging & merging super headers (prevents "You can't merge frozen and non-frozen columns.")
  sheet.setFrozenColumns(0);
  sheet.setFrozenRows(0);
  // Unmerge Row 1 before rewriting headers safely
  sheet.getRange(1, 1, 1, Math.max(colCount, sheet.getMaxColumns())).breakApart();

  // Build Row 1 (Super Headers)
  const row1 = new Array(colCount).fill('');
  let cursor = 0;
  (def.superGroups || []).forEach(g => {
    if (cursor < colCount) row1[cursor] = g.label;
    cursor += g.span;
  });

  sheet.getRange(1, 1, 1, colCount).setValues([row1])
    .setBackground(LIGHT_THEME.HEADER_BG)
    .setFontColor(LIGHT_THEME.HEADER_TEXT)
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 30);

  // Merge super header groups
  cursor = 1;
  (def.superGroups || []).forEach(g => {
    if (g.span > 1 && cursor + g.span - 1 <= colCount) {
      sheet.getRange(1, cursor, 1, g.span).merge();
    }
    cursor += g.span;
  });

  // Row 2 (Sub Headers)
  sheet.getRange(2, 1, 1, colCount).setValues([def.headers])
    .setBackground(LIGHT_THEME.SUBHEADER_BG)
    .setFontColor(LIGHT_THEME.SUBHEADER_TEXT)
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(2, 32);

  sheet.setFrozenRows(def.freezeRows || 2);
  if (def.freezeCols > 0) sheet.setFrozenColumns(def.freezeCols);
  (def.hiddenCols || []).forEach(c => {
    if (c <= colCount) sheet.hideColumns(c);
  });

  // Store internal key mapping in DeveloperMetadata / Note on cell A2 if needed?
  // Better: we know def.keys directly from getBatchTabDefinitions / getMasterTabDefinitions!
  return sheet;
}

function ensure2TierTabSheetFast_(ss, def) {
  const sheet = ss.getSheetByName(def.name);
  if (!sheet || sheet.getLastRow() < 2 || sheet.getLastColumn() < def.headers.length) {
    return apply2TierTabFormat_(ss, def);
  }
  return sheet;
}

function findBatchSpreadsheetIfExists_(inst, program, batch) {
  const instCode = String(inst || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const progClean = clean(program || 'General');
  const batchClean = clean(batch || 'General');
  const propKey = `SS_BATCH_${instCode}_${progClean}_${batchClean}`.replace(/\s+/g, '_').toUpperCase();
  const props = PropertiesService.getScriptProperties();
  const existingId = props.getProperty(propKey);
  if (existingId) {
    try { return SpreadsheetApp.openById(existingId); } catch (_) {}
  }

  const root = getRootFolder_();
  const instFolder = findSubfolder_(root, instCode);
  if (!instFolder) return null;
  const progFolderName = `${instCode} ${progClean}`;
  const progFolder = findSubfolder_(instFolder, progFolderName) || findSubfolder_(instFolder, progClean);
  if (!progFolder) return null;
  const batchFolderName = `${progFolderName} ${batchClean}`;
  const batchFolder = findSubfolder_(progFolder, batchFolderName) || findSubfolder_(progFolder, batchClean);
  if (!batchFolder) return null;
  const ssName = `${instCode} ${progClean} ${batchClean}`;
  const files = batchFolder.getFilesByName(ssName);
  if (!files.hasNext()) return null;
  const ss = SpreadsheetApp.openById(files.next().getId());
  props.setProperty(propKey, ss.getId());
  return ss;
}

function getOrCreateBatchSpreadsheet_(inst, program, batch) {
  const instCode = String(inst || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const progClean = clean(program || 'General');
  const batchClean = clean(batch || 'General');
  const propKey = `SS_BATCH_${instCode}_${progClean}_${batchClean}`.replace(/\s+/g, '_').toUpperCase();
  const props = PropertiesService.getScriptProperties();
  const existingId = props.getProperty(propKey);

  if (existingId) {
    try {
      const ss = SpreadsheetApp.openById(existingId);
      return { ss, fileUrl: ss.getUrl(), folderUrl: ensureBatchFolderAndPhotos_(instCode, progClean, batchClean).batchFolder.getUrl() };
    } catch (_) {}
  }

  const { batchFolder } = ensureBatchFolderAndPhotos_(instCode, progClean, batchClean);
  const ssName = `${instCode} ${progClean} ${batchClean}`;
  const files = batchFolder.getFilesByName(ssName);
  let ss;
  if (files.hasNext()) {
    ss = SpreadsheetApp.openById(files.next().getId());
  } else {
    ss = SpreadsheetApp.create(ssName);
    const f = DriveApp.getFileById(ss.getId());
    f.moveTo(batchFolder);
  }

  props.setProperty(propKey, ss.getId());
  const defs = getBatchTabDefinitions(instCode === 'CEC');
  defs.forEach(def => apply2TierTabFormat_(ss, def));
  const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Laporan 1');
  if (defaultSheet && ss.getSheets().length > 1) ss.deleteSheet(defaultSheet);

  return { ss, fileUrl: ss.getUrl(), folderUrl: batchFolder.getUrl() };
}

function getOrCreateMasterSpreadsheet_(inst) {
  const instCode = String(inst || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const propKey = `SS_MASTER_${instCode}_ID`;
  const props = PropertiesService.getScriptProperties();
  const existingId = props.getProperty(propKey);
  const root = getRootFolder_();
  const instFolder = getOrCreateSubfolder_(root, instCode);

  if (existingId) {
    try { return SpreadsheetApp.openById(existingId); } catch (_) {}
  }

  const ssName = `${instCode} - Master Data`;
  const files = instFolder.getFilesByName(ssName);
  let ss;
  if (files.hasNext()) {
    ss = SpreadsheetApp.openById(files.next().getId());
  } else {
    ss = SpreadsheetApp.create(ssName);
    DriveApp.getFileById(ss.getId()).moveTo(instFolder);
  }
  props.setProperty(propKey, ss.getId());
  getMasterTabDefinitions().forEach(def => apply2TierTabFormat_(ss, def));
  const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Laporan 1');
  if (defaultSheet && ss.getSheets().length > 1) ss.deleteSheet(defaultSheet);
  return ss;
}

// ============================================================
// WEB APP ENDPOINTS (doGet / doPost)
// ============================================================

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!isAuthorized_(params.secret)) return jsonResponse_({ ok: false, error: 'Unauthorized' });
    const action = params.action || 'ping';
    if (action === 'ping') return jsonResponse_({ ok: true, service: 'TopsCore Sheets API v2' });
    if (action === 'readTab') {
      const ss = params.batch
        ? getOrCreateBatchSpreadsheet_(params.institution, params.program, params.batch).ss
        : getOrCreateMasterSpreadsheet_(params.institution);
      const sheet = ss.getSheetByName(params.tab || 'Students');
      if (!sheet) return jsonResponse_({ ok: false, error: 'Tab not found' });
      return jsonResponse_({ ok: true, rows: readSheetObjects_(sheet, 2) });
    }
    return jsonResponse_({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Invalid JSON payload' });
  }
  if (!isAuthorized_(body.secret)) return jsonResponse_({ ok: false, error: 'Unauthorized' });

  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    switch (body.action) {
      case 'upsertStudents':
        return jsonResponse_(handleUpsertStudents_(body.institution, body.rows || []));
      case 'upsertMasterBatches':
        return jsonResponse_(handleUpsertMasterBatches_(body.institution, body.rows || []));
      case 'upsertTutors':
        return jsonResponse_(handleUpsertTutors_(body.rows || []));
      case 'upsertSchedule':
        return jsonResponse_(handleUpsertSchedule_(body.institution, body.rows || []));
      case 'uploadPhoto':
        return jsonResponse_(handleUploadPhoto_(body));
      case 'uploadAudio':
        return jsonResponse_(handleUploadAudio_(body));
      case 'reorganizeAudio':
        return jsonResponse_(handleReorganizeAudio_(body.moves || []));
      case 'reorganizePhotos':
        return jsonResponse_(handleReorganizePhotos_(body.moves || []));
      case 'cleanupLegacy':
        return jsonResponse_(handleCleanupLegacy_());
      case 'renameHierarchyFolders':
        return jsonResponse_(handleRenameHierarchyFolders_());
      case 'renameLegacyPhotos':
        return jsonResponse_(handleRenameLegacyPhotos_());
      case 'auditPhotoNames':
        return jsonResponse_(handleAuditPhotoNames_());
      case 'normalizeAllPhotos':
        return jsonResponse_(handleNormalizeAllPhotos_(body || {}));
      case 'upsertAttendance':
        return jsonResponse_(handleUpsertAttendance_(body));
      case 'getAttendance':
        return jsonResponse_(handleGetAttendance_(body));
      case 'upsertGrades':
        return jsonResponse_(handleUpsertGrades_(body));
      case 'getGrades':
        return jsonResponse_(handleGetGrades_(body));
      case 'deleteGrade':
        return jsonResponse_(handleDeleteGrade_(body));
      case 'upsertFinalEvaluation':
        return jsonResponse_(handleUpsertFinalEvaluation_(body));
      case 'upsertVocab':
        return jsonResponse_(handleUpsertVocab_(body));
      case 'syncThemeColors':
        return jsonResponse_(handleSyncThemeColors_(body.theme || {}));
      case 'archiveAttemptAnswers':
        return jsonResponse_(handleArchiveAttemptAnswers_(body));
      case 'fetchExternalXlsx':
        return jsonResponse_(handleFetchExternalXlsx_(body));
      case 'pushCampSheetValues':
        return jsonResponse_(handlePushCampSheetValues_(body));
      case 'saveSnapshot':
        return jsonResponse_(handleSaveSnapshot_(body));
      default:
        return jsonResponse_({ ok: false, error: 'Unknown action: ' + body.action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function handleSaveSnapshot_(body) {
  const rootIt = DriveApp.getFoldersByName(TOPSCORE_FOLDER_NAME);
  const root = rootIt.hasNext() ? rootIt.next() : DriveApp.createFolder(TOPSCORE_FOLDER_NAME);
  const snapIt = root.getFoldersByName('_Snapshots');
  const snapFolder = snapIt.hasNext() ? snapIt.next() : root.createFolder('_Snapshots');
  const stamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd_HHmmss');
  const fileName = String(body.fileName || `topscore_snapshot_${stamp}.json`);
  const content = typeof body.snapshot === 'string' ? body.snapshot : JSON.stringify(body.snapshot || {}, null, 2);
  const file = snapFolder.createFile(fileName, content, MimeType.PLAIN_TEXT);
  return { ok: true, fileId: file.getId(), fileName: file.getName() };
}

function isAuthorized_(secret) {
  const expected = PropertiesService.getScriptProperties().getProperty('TOPSCORE_API_SECRET');
  return Boolean(expected && secret && secret === expected);
}

function readSheetObjects_(sheet, headerRow = 2) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= headerRow) return [];
  const headers = values[headerRow - 1];
  return values.slice(headerRow).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

function readSheetObjectsByKeys_(sheet, keys, headerRow = 2) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= headerRow) return [];
  return values.slice(headerRow).map(row => {
    const obj = {};
    keys.forEach((k, i) => { obj[k] = row[i]; });
    return obj;
  });
}

// ============================================================
// ACTION HANDLERS (BATCH-SCOPED, 2-TIER HEADERS, SORTED)
// ============================================================

function handleUpsertStudents_(institution, rows) {
  const instCode = String(institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const def = getBatchTabDefinitions(instCode === 'CEC').find(d => d.name === 'Students');
  const keys = def.keys;

  // Group rows by Program + Batch
  const groups = {};
  rows.forEach(r => {
    const prog = String(r.program || 'General').trim();
    const batch = String(r.batch || 'General').trim();
    const gKey = prog + '::' + batch;
    if (!groups[gKey]) groups[gKey] = { prog, batch, items: [] };
    groups[gKey].items.push(r);
  });

  const batchLinks = [];
  let totalInserted = 0;
  let totalUpdated = 0;

  Object.keys(groups).forEach(gKey => {
    const g = groups[gKey];
    const { ss, fileUrl, folderUrl } = getOrCreateBatchSpreadsheet_(instCode, g.prog, g.batch);
    const sheet = apply2TierTabFormat_(ss, def);

    // Sort deterministically: Level asc -> Name A-Z
    g.items.sort((a, b) => {
      const la = Number(a.level ?? 999);
      const lb = Number(b.level ?? 999);
      if (la !== lb) return la - lb;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

    const data = sheet.getDataRange().getValues();
    const existingRowMap = {};
    for (let r = 2; r < data.length; r++) {
      const idVal = String(data[r][0] || '').trim();
      if (idVal) existingRowMap[idVal] = r + 1;
    }

    let inserted = 0;
    let updated = 0;
    const newRows = [];

    g.items.forEach(item => {
      const targetRow = existingRowMap[String(item.id)];
      const rowNum = targetRow || (sheet.getLastRow() + newRows.length + 1);
      const photoUrlCol = colLetterOf_(keys, 'photo_url');
      const dobCol = colLetterOf_(keys, 'birth_date');
      const rowArr = keys.map(k => {
        if (k === 'photo_preview') return `=IF(${photoUrlCol}${rowNum}="","",IMAGE(${photoUrlCol}${rowNum}))`;
        if (k === 'age') return `=IF(${dobCol}${rowNum}="","",DATEDIF(${dobCol}${rowNum},TODAY(),"Y"))`;
        return item[k] !== undefined && item[k] !== null ? item[k] : '';
      });
      if (targetRow) {
        sheet.getRange(targetRow, 1, 1, keys.length).setValues([rowArr]);
        updated++;
      } else {
        newRows.push(rowArr);
        inserted++;
      }
    });

    if (newRows.length > 0) {
      const startRow = Math.max(3, sheet.getLastRow() + 1);
      sheet.getRange(startRow, 1, newRows.length, keys.length).setValues(newRows);
    }

    totalInserted += inserted;
    totalUpdated += updated;
    batchLinks.push({ institution: instCode, program: g.prog, batch: g.batch, folder_url: folderUrl, sheet_url: fileUrl, count: g.items.length });
  });

  return { ok: true, institution: instCode, inserted: totalInserted, updated: totalUpdated, batches: batchLinks };
}

function handleUpsertMasterBatches_(institution, rows) {
  const instCode = String(institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const ss = getOrCreateMasterSpreadsheet_(instCode);
  const def = getMasterTabDefinitions().find(d => d.name === 'Batches');
  const sheet = apply2TierTabFormat_(ss, def);

  if (sheet.getLastRow() > 2) {
    sheet.getRange(3, 1, sheet.getLastRow() - 2, def.keys.length).clearContent();
  }
  const values = rows.map(r => def.keys.map(k => (r[k] !== undefined ? r[k] : '')));
  if (values.length > 0) {
    sheet.getRange(3, 1, values.length, def.keys.length).setValues(values);
  }
  return { ok: true, institution: instCode, count: values.length };
}

function handleUpsertTutors_(rows) {
  const def = getMasterTabDefinitions().find(d => d.name === 'Tutors');
  const photoUrlCol = colLetterOf_(def.keys, 'photo_url');
  const dobCol = colLetterOf_(def.keys, 'birth_date');
  const summary = {};
  ['CEC', 'TOP'].forEach(instCode => {
    const ss = getOrCreateMasterSpreadsheet_(instCode);
    const sheet = apply2TierTabFormat_(ss, def);
    if (sheet.getLastRow() > 2) {
      sheet.getRange(3, 1, sheet.getLastRow() - 2, def.keys.length).clearContent();
    }
    const sorted = rows.slice().sort((a, b) => String(a.full_name || '').localeCompare(String(b.full_name || '')));
    const values = sorted.map((t, idx) => {
      const rowNum = 3 + idx;
      return def.keys.map(k => {
        if (k === 'id') return t.id || '';
        if (k === 'code') return t.code || '';
        if (k === 'photo_preview') return `=IF(${photoUrlCol}${rowNum}="","",IMAGE(${photoUrlCol}${rowNum}))`;
        if (k === 'full_name') return t.full_name || '';
        if (k === 'nickname') return t.nickname || '';
        if (k === 'gender') return t.gender || '';
        if (k === 'birth_date') return t.birth_date || '';
        if (k === 'age') return `=IF(${dobCol}${rowNum}="","",DATEDIF(${dobCol}${rowNum},TODAY(),"Y"))`;
        if (k === 'specialty') return t.specialty || '';
        if (k === 'status') return t.is_active === false ? 'INACTIVE' : 'ACTIVE';
        if (k === 'photo_url') return t.photo_url || '';
        return t[k] !== undefined ? t[k] : '';
      });
    });
    if (values.length > 0) sheet.getRange(3, 1, values.length, def.keys.length).setValues(values);
    summary[instCode] = values.length;
  });
  return { ok: true, synced: summary };
}

function handleUpsertSchedule_(institution, rows) {
  const instCode = String(institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const ss = getOrCreateMasterSpreadsheet_(instCode);
  const def = getMasterTabDefinitions().find(d => d.name === 'Schedule & Venue');
  const sheet = apply2TierTabFormat_(ss, def);

  if (sheet.getLastRow() > 2) {
    sheet.getRange(3, 1, sheet.getLastRow() - 2, def.keys.length).clearContent();
  }
  const sorted = rows.slice().sort((a, b) => {
    const la = Number(a.level ?? 99);
    const lb = Number(b.level ?? 99);
    if (la !== lb) return la - lb;
    return String(a.class_name || '').localeCompare(String(b.class_name || ''));
  });
  const values = sorted.map(item => def.keys.map(k => (item[k] !== undefined ? item[k] : '')));
  if (values.length > 0) sheet.getRange(3, 1, values.length, def.keys.length).setValues(values);
  return { ok: true, institution: instCode, count: values.length };
}

function handleUploadPhoto_(body) {
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const isTutor = Boolean(body.isTutor || String(body.program || '').toLowerCase() === 'tutor');
  let photosFolder;
  let fileName;
  let legacyFileNames = [];

  if (isTutor) {
    photosFolder = getOrCreateSubfolder_(getRootFolder_(), 'Tutor Photos');
    const tutorClean = clean(body.studentName || body.tutorName || 'Tutor');
    fileName = `Tutor - ${tutorClean}.jpg`;
  } else {
    const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
    photosFolder = ensureBatchFolderAndPhotos_(inst, body.program, body.batch).photosFolder;
    const progClean = clean(body.program);
    const batchClean = clean(body.batch);
    const nisClean = clean(body.nis);
    const nameClean = clean(body.studentName);
    const prefix = [inst, progClean, batchClean].filter(Boolean).join(' ');
    const baseParts = [prefix];
    if (nisClean) baseParts.push(nisClean);
    if (nameClean) baseParts.push(nameClean);
    const baseName = baseParts.filter(Boolean).join(' - ');
    const ext = 'jpg';
    fileName = `${baseName}.${ext}`;

    // Match legacy underscore, no-NIS, and em-dash / en-dash filenames so overwrite archives them cleanly
    const legacyCandidates = [
      [inst, progClean, batchClean, nisClean, nameClean].filter(Boolean).join('_'),
      `${prefix} - ${nameClean}`,
      `${prefix} \u2014 ${nameClean}`,
      `${prefix} \u2013 ${nameClean}`
    ];
    if (nisClean) {
      legacyCandidates.push(
        `${prefix} \u2014 ${nisClean} \u2014 ${nameClean}`,
        `${prefix} \u2013 ${nisClean} \u2013 ${nameClean}`
      );
    }
    legacyFileNames = Array.from(new Set(
      legacyCandidates.filter(Boolean).map(n => `${n}.${ext}`).filter(n => n !== fileName)
    ));
  }

  const existingFiles = photosFolder.getFilesByName(fileName);
  const legacyIterators = legacyFileNames.map(n => photosFolder.getFilesByName(n));
  const hasAnyExisting = existingFiles.hasNext() || legacyIterators.some(it => it.hasNext());

  if (hasAnyExisting) {
    if (!body.overwrite) {
      const firstIt = existingFiles.hasNext() ? existingFiles : legacyIterators.find(it => it.hasNext());
      const existing = firstIt.next();
      return {
        ok: true,
        fileId: existing.getId(),
        fileName: existing.getName(),
        photoUrl: 'https://lh3.googleusercontent.com/d/' + existing.getId(),
        skipped: true
      };
    }

    // Archive previous active photo(s) into "<photosFolderName> old" subfolder with sequential suffix: - 1, - 2, - 3
    const oldFolderName = `${photosFolder.getName()} old`;
    const legacyHyphenName = `${photosFolder.getName()}-old`;
    let oldFolder = findSubfolder_(photosFolder, oldFolderName) || findSubfolder_(photosFolder, legacyHyphenName);
    if (oldFolder) {
      if (oldFolder.getName() !== oldFolderName) oldFolder.setName(oldFolderName);
    } else {
      oldFolder = photosFolder.createFolder(oldFolderName);
    }

    let maxIdx = 0;
    const escBase = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const archiveRe = new RegExp('^' + escBase + '\\s*-\\s*(\\d+)\\.' + ext + '$', 'i');
    const anyArchiveRe = /^.+\s-\s\d+\.(?:jpg|jpeg|png|webp)$/i;

    const oldFilesIt = oldFolder.getFiles();
    while (oldFilesIt.hasNext()) {
      const f = oldFilesIt.next();
      const m = f.getName().match(archiveRe);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxIdx) maxIdx = n;
      }
    }

    // Sweep any legacy archived files (- 1, - 2, ...) still sitting in photosFolder into oldFolder
    const rootFilesIt = photosFolder.getFiles();
    const toSweep = [];
    while (rootFilesIt.hasNext()) {
      const f = rootFilesIt.next();
      const name = f.getName();
      const m = name.match(archiveRe);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxIdx) maxIdx = n;
      }
      if (anyArchiveRe.test(name)) {
        toSweep.push(f);
      }
    }
    toSweep.forEach(f => f.moveTo(oldFolder));

    const archiveFileList = (it) => {
      if (!it) return;
      while (it.hasNext()) {
        maxIdx += 1;
        const oldFile = it.next();
        oldFile.setName(`${baseName} - ${maxIdx}.${ext}`);
        oldFile.moveTo(oldFolder);
      }
    };
    archiveFileList(existingFiles);
    legacyIterators.forEach(archiveFileList);
  }

  const rawB64 = String(body.base64 || '').replace(/^data:image\/\w+;base64,/, '');
  const blob = Utilities.newBlob(Utilities.base64Decode(rawB64), body.mimeType || 'image/jpeg', fileName);
  const file = photosFolder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, fileId: file.getId(), fileName, photoUrl: 'https://lh3.googleusercontent.com/d/' + file.getId() };
}

function resolveAudioTargetFolder_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const prog = String(body.program || 'Camp').trim();
  const batch = String(body.batch || '').trim();
  const { batchFolder } = ensureBatchFolderAndPhotos_(inst, prog, batch);
  const getOrCreateFolder_ = (parent, name) => {
    const it = parent.getFoldersByName(name);
    return it.hasNext() ? it.next() : parent.createFolder(name);
  };
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();

  // Rolling hierarchy: batchFolder -> <Inst Prog Batch - ClassName> -> <Prog Batch - ClassName - NIS - StudentName> -> <Test NN>
  let targetFolder = batchFolder;
  const batchLabel = clean(batchFolder.getName()) || `${inst} ${prog}${batch ? ' ' + batch : ''}`;
  const batchNoInst = batchLabel.replace(/^(CEC|TOP)\s+/i, '').trim() || `${prog}${batch ? ' ' + batch : ''}`;
  const className = clean(body.className);
  const nisPart = clean(body.studentNis);
  const namePart = clean(body.studentName) || 'Student';
  if (className) {
    targetFolder = getOrCreateFolder_(targetFolder, `${batchLabel} - ${className}`);
  }
  const studentPrefix = className ? `${batchNoInst} - ${className}` : batchNoInst;
  const studentFolderName = nisPart
    ? `${studentPrefix} - ${nisPart} - ${namePart}`
    : `${studentPrefix} - ${namePart}`;
  targetFolder = getOrCreateFolder_(targetFolder, studentFolderName);
  const topicFolder = clean(body.topicFolder);
  if (topicFolder) {
    targetFolder = getOrCreateFolder_(targetFolder, topicFolder);
  }
  return { targetFolder, clean, nisPart, namePart, topicFolder, studentFolderName };
}

function handleUploadAudio_(body) {
  const { targetFolder, clean, nisPart, namePart, topicFolder, studentFolderName } = resolveAudioTargetFolder_(body);
  const mime = String(body.mimeType || 'audio/webm').split(';')[0].trim();
  const ext = mime.includes('mp4') ? 'm4a' : (mime.includes('ogg') ? 'ogg' : (mime.includes('aac') ? 'aac' : 'webm'));
  const dateCompact = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd');
  const timePart = Utilities.formatDate(new Date(), 'Asia/Makassar', 'HHmmss');
  const qPart = body.questionNumber ? `Q${String(body.questionNumber).padStart(2, '0')}` : '';
  const nameParts = [];
  if (nisPart) nameParts.push(nisPart);
  nameParts.push(namePart);
  if (topicFolder) nameParts.push(topicFolder);
  if (qPart) nameParts.push(qPart);
  nameParts.push(`${dateCompact}_${timePart}`);
  const fileName = `${nameParts.join(' - ')}.${ext}`;
  const rawB64 = String(body.base64 || '').replace(/^data:audio\/[^;]+;base64,/, '');
  const blob = Utilities.newBlob(Utilities.base64Decode(rawB64), mime, fileName);
  const file = targetFolder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { ok: true, fileId: file.getId(), fileName, folderPath: studentFolderName, fileUrl: file.getUrl() };
}

function handleReorganizeAudio_(moves) {
  let moved = 0;
  let errors = 0;
  (moves || []).forEach(m => {
    try {
      const file = DriveApp.getFileById(m.fileId);
      const { targetFolder } = resolveAudioTargetFolder_(m);
      if (m.newName) file.setName(m.newName);
      file.moveTo(targetFolder);
      moved++;
    } catch (_) {
      errors++;
    }
  });
  return { ok: true, moved, errors };
}

/**
 * Move existing Drive photos into <Inst>/<Program>/<Batch>/Photos/ and rename without changing File IDs
 */
function handleReorganizePhotos_(moves) {
  let moved = 0;
  let errors = 0;
  moves.forEach(m => {
    try {
      const file = DriveApp.getFileById(m.fileId);
      const { photosFolder } = ensureBatchFolderAndPhotos_(m.institution, m.program, m.batch);
      if (m.newName && file.getName() !== m.newName) file.setName(m.newName);
      file.moveTo(photosFolder);
      moved++;
    } catch (e) {
      errors++;
    }
  });
  return { ok: true, moved, errors };
}

/**
 * Normalizes existing Drive photo filenames that still use underscores (_) or em/en-dashes (— / –)
 * into "<Inst> <Program> <Batch> - <NIS> - <Student Name>.<ext>" (or without NIS if absent),
 * preserving Google Drive file IDs so photo_url in Supabase remains valid.
 */
function handleRenameLegacyPhotos_() {
  const root = getRootFolder_();
  const renamed = [];
  const normalizeFileName = (rawName, batchPrefix) => {
    const dotIdx = rawName.lastIndexOf('.');
    const stem = dotIdx > 0 ? rawName.slice(0, dotIdx) : rawName;
    const ext = dotIdx > 0 ? rawName.slice(dotIdx) : '.jpg';

    // Preserve trailing archive index " - 1" if present
    const archMatch = stem.match(/^(.*?)\s*[-\u2013\u2014]\s*(\d+)$/);
    const core = archMatch ? archMatch[1].trim() : stem.trim();
    const suffix = archMatch ? ` - ${archMatch[2]}` : '';

    // Normalize em-dash / en-dash to ASCII hyphen
    let nextCore = core.replace(/\s*[\u2013\u2014]\s*/g, ' - ');

    // Convert underscore-delimited names: Inst_Program_Batch_[NIS_]StudentName
    if (nextCore.indexOf('_') !== -1) {
      const parts = nextCore.split('_').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 4) {
        const prefix = parts.slice(0, 3).join(' ');
        const rest = parts.slice(3);
        nextCore = [prefix].concat(rest).join(' - ');
      } else if (parts.length >= 2 && batchPrefix) {
        nextCore = [batchPrefix].concat(parts).join(' - ');
      } else {
        nextCore = parts.join(' - ');
      }
    }

    const candidate = `${nextCore}${suffix}${ext}`;
    return candidate !== rawName ? candidate : null;
  };

  ['CEC', 'TOP'].forEach(instCode => {
    const instFolder = findSubfolder_(root, instCode);
    if (!instFolder) return;
    const progIt = instFolder.getFolders();
    while (progIt.hasNext()) {
      const pf = progIt.next();
      const batchIt = pf.getFolders();
      while (batchIt.hasNext()) {
        const bf = batchIt.next();
        const batchPrefix = bf.getName();
        const photosFolder = findSubfolder_(bf, `${batchPrefix} Photos`) || findSubfolder_(bf, 'Photos');
        if (!photosFolder) continue;

        const renamedActiveById = {};
        const processFolder = (folder, isArchive) => {
          const filesIt = folder.getFiles();
          while (filesIt.hasNext()) {
            const f = filesIt.next();
            const oldName = f.getName();
            const newName = normalizeFileName(oldName, batchPrefix);
            if (newName) {
              f.setName(newName);
              if (!isArchive) renamedActiveById[f.getId()] = newName;
              renamed.push({ fileId: f.getId(), from: oldName, to: newName });
            }
          }
        };

        processFolder(photosFolder, false);
        const oldFolder = findSubfolder_(photosFolder, `${photosFolder.getName()} old`)
          || findSubfolder_(photosFolder, `${photosFolder.getName()}-old`);
        if (oldFolder) processFolder(oldFolder, true);

        // Sync updated photo_filename into the batch's Students sheet (matching by Drive fileId or normalizing legacy filename)
        try {
          const def = getBatchTabDefinitions(instCode === 'CEC').find(d => d.name === 'Students');
          const urlIdx = def ? def.keys.indexOf('photo_url') : -1;
          const fnameIdx = def ? def.keys.indexOf('photo_filename') : -1;
          if (urlIdx >= 0 && fnameIdx >= 0) {
            const ssFiles = bf.getFilesByType(MimeType.GOOGLE_SHEETS);
            while (ssFiles.hasNext()) {
              const ss = SpreadsheetApp.openById(ssFiles.next().getId());
              const stuSheet = ss.getSheetByName('Students');
              if (!stuSheet || stuSheet.getLastRow() < 3) continue;
              const data = stuSheet.getDataRange().getValues();
              for (let r = 2; r < data.length; r++) {
                const urlVal = String(data[r][urlIdx] || '');
                const idMatch = urlVal.match(/\/d\/([a-zA-Z0-9_-]+)/);
                const fid = idMatch ? idMatch[1] : '';
                const curFname = String(data[r][fnameIdx] || '').trim();
                const targetFname = (fid && renamedActiveById[fid])
                  || (curFname ? normalizeFileName(curFname, batchPrefix) : null);
                if (targetFname && targetFname !== curFname) {
                  stuSheet.getRange(r + 1, fnameIdx + 1).setValue(targetFname);
                }
              }
            }
          }
        } catch (sheetErr) {
          // Non-fatal: Drive files were already renamed cleanly
        }
      }
    }
  });

  return { ok: true, count: renamed.length, renamed };
}

function renameLegacyPhotos() {
  return handleRenameLegacyPhotos_();
}

function handleAuditPhotoNames_() {
  const root = getRootFolder_();
  const report = {
    ok: true,
    totalActivePhotos: 0,
    totalArchivedPhotos: 0,
    withNisCount: 0,
    withoutNisCount: 0,
    strayImagesOutsidePhotosFolder: [],
    strayArchiveInActive: [],
    duplicateNamesInPhotos: [],
    doubleSpacesOrTrailingSpace: [],
    nonJpgExtensions: [],
    archiveAnomalies: [],
    activeAnomalies: [],
    sheetMismatches: [],
    sheetEmptyFilenameWithUrl: []
  };

  const scanStrayImages = (folder, pathLabel) => {
    const it = folder.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      const n = f.getName();
      if (/\.(jpg|jpeg|png|webp|gif)$/i.test(n)) {
        report.strayImagesOutsidePhotosFolder.push(`${pathLabel}/${n}`);
      }
    }
  };

  scanStrayImages(root, 'ROOT');

  ['CEC', 'TOP'].forEach(instCode => {
    const instFolder = findSubfolder_(root, instCode);
    if (!instFolder) return;
    scanStrayImages(instFolder, instCode);

    const def = getBatchTabDefinitions(instCode === 'CEC').find(d => d.name === 'Students');
    const nisIdx = def ? def.keys.indexOf('nis') : -1;
    const nameIdx = def ? def.keys.indexOf('name') : -1;
    const urlIdx = def ? def.keys.indexOf('photo_url') : -1;
    const fnameIdx = def ? def.keys.indexOf('photo_filename') : -1;

    const progIt = instFolder.getFolders();
    while (progIt.hasNext()) {
      const pf = progIt.next();
      scanStrayImages(pf, `${instCode}/${pf.getName()}`);
      const batchIt = pf.getFolders();
      while (batchIt.hasNext()) {
        const bf = batchIt.next();
        const batchPrefix = bf.getName();
        scanStrayImages(bf, batchPrefix);

        const photosFolder = findSubfolder_(bf, `${batchPrefix} Photos`) || findSubfolder_(bf, 'Photos');
        if (!photosFolder) continue;

        const driveActiveById = {};
        const seenNames = {};
        const fIt = photosFolder.getFiles();
        while (fIt.hasNext()) {
          const f = fIt.next();
          const n = f.getName();
          report.totalActivePhotos++;
          driveActiveById[f.getId()] = n;

          const normKey = n.toLowerCase();
          if (seenNames[normKey]) {
            report.duplicateNamesInPhotos.push(`${batchPrefix}/${n}`);
          }
          seenNames[normKey] = true;

          if (/\s{2,}|\s+\./.test(n)) {
            report.doubleSpacesOrTrailingSpace.push(`${batchPrefix}/${n}`);
          }
          if (!/\.jpg$/i.test(n)) {
            report.nonJpgExtensions.push(`${batchPrefix}/${n}`);
          }
          if (/[_\u2013\u2014]/.test(n) || !n.startsWith(batchPrefix + ' - ')) {
            report.activeAnomalies.push(`${batchPrefix}/${n}`);
          }
          if (/^.+ - \d+\.(?:jpg|jpeg|png|webp)$/i.test(n)) {
            report.strayArchiveInActive.push(`${batchPrefix}/${n}`);
          }
          const afterPrefix = n.startsWith(batchPrefix + ' - ') ? n.slice(batchPrefix.length + 3) : n;
          if (afterPrefix.indexOf(' - ') !== -1) {
            report.withNisCount++;
          } else {
            report.withoutNisCount++;
          }
        }

        const oldFolder = findSubfolder_(photosFolder, `${photosFolder.getName()} old`)
          || findSubfolder_(photosFolder, `${photosFolder.getName()}-old`);
        if (oldFolder) {
          const oIt = oldFolder.getFiles();
          while (oIt.hasNext()) {
            const f = oIt.next();
            const n = f.getName();
            report.totalArchivedPhotos++;
            if (/[_\u2013\u2014]/.test(n) || !n.startsWith(batchPrefix + ' - ')) {
              report.archiveAnomalies.push(`${batchPrefix}/old/${n}`);
            }
          }
        }

        try {
          const ssFiles = bf.getFilesByType(MimeType.GOOGLE_SHEETS);
          while (ssFiles.hasNext()) {
            const ss = SpreadsheetApp.openById(ssFiles.next().getId());
            const stuSheet = ss.getSheetByName('Students');
            if (!stuSheet || stuSheet.getLastRow() < 3) continue;
            const data = stuSheet.getDataRange().getValues();
            for (let r = 2; r < data.length; r++) {
              const nisVal = nisIdx >= 0 ? String(data[r][nisIdx] || '').trim() : '';
              const stuName = nameIdx >= 0 ? String(data[r][nameIdx] || '').trim() : '';
              const urlVal = urlIdx >= 0 ? String(data[r][urlIdx] || '') : '';
              const curFname = fnameIdx >= 0 ? String(data[r][fnameIdx] || '').trim() : '';
              const idMatch = urlVal.match(/\/d\/([a-zA-Z0-9_-]+)/);
              const fid = idMatch ? idMatch[1] : '';
              const driveName = fid ? (driveActiveById[fid] || '') : '';
              if (fid && !curFname) {
                report.sheetEmptyFilenameWithUrl.push({ batch: batchPrefix, name: stuName, nis: nisVal, driveFname: driveName });
              }
              if (curFname && (/[_\u2013\u2014]/.test(curFname) || (driveName && curFname !== driveName))) {
                report.sheetMismatches.push({ batch: batchPrefix, name: stuName, nis: nisVal, sheetFname: curFname, driveFname: driveName });
              }
            }
          }
        } catch (e) {}
      }
    }
  });
  return report;
}

/**
 * Full normalization across ALL TOP & CEC batches:
 * 1. Ensures every active student photo_url file in Photos is named "<Inst> <Program> <Batch> - [<NIS> - ]<Student Name>.<ext>"
 *    (stripping any stray " - 1" suffix if that fileId is the student's active photo_url).
 * 2. Moves any non-active archive files (" - 1", " - 2", ...) out of active Photos into "<PhotosFolder> old".
 * 3. Syncs Students sheet photo_filename to match Drive exactly.
 */
function handleNormalizeAllPhotos_(body) {
  const root = getRootFolder_();
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const summary = {
    ok: true,
    renamedActive: 0,
    movedToOld: 0,
    dedupedToOld: 0,
    sheetUpdated: 0,
    details: []
  };

  // Optional authoritative Supabase map: { fileId, nis, name, batchPrefix }
  const sbByFileId = {};
  const sbByBatchAndName = {};
  if (body && Array.isArray(body.students)) {
    body.students.forEach(s => {
      const fid = clean(s.fileId);
      const nis = clean(s.nis);
      const name = clean(s.name);
      const bp = clean(s.batchPrefix);
      if (fid) sbByFileId[fid] = { nis, name, batchPrefix: bp };
      if (bp && name) sbByBatchAndName[`${bp.toLowerCase()}::${name.toLowerCase()}`] = { fid, nis, name };
    });
  }

  ['CEC', 'TOP'].forEach(instCode => {
    const instFolder = findSubfolder_(root, instCode);
    if (!instFolder) return;
    const def = getBatchTabDefinitions(instCode === 'CEC').find(d => d.name === 'Students');
    const nisIdx = def ? def.keys.indexOf('nis') : -1;
    const nameIdx = def ? def.keys.indexOf('name') : -1;
    const urlIdx = def ? def.keys.indexOf('photo_url') : -1;
    const fnameIdx = def ? def.keys.indexOf('photo_filename') : -1;

    const progIt = instFolder.getFolders();
    while (progIt.hasNext()) {
      const pf = progIt.next();
      const batchIt = pf.getFolders();
      while (batchIt.hasNext()) {
        const bf = batchIt.next();
        const batchPrefix = bf.getName();
        const photosFolder = findSubfolder_(bf, `${batchPrefix} Photos`) || findSubfolder_(bf, 'Photos');
        if (!photosFolder) continue;

        const studentByFileId = {};
        const studentByName = {};
        let stuSheet = null;
        let sheetData = null;
        try {
          const ssFiles = bf.getFilesByType(MimeType.GOOGLE_SHEETS);
          while (ssFiles.hasNext()) {
            const ss = SpreadsheetApp.openById(ssFiles.next().getId());
            const candidate = ss.getSheetByName('Students');
            if (candidate && candidate.getLastRow() >= 3) {
              stuSheet = candidate;
              sheetData = candidate.getDataRange().getValues();
              break;
            }
          }
        } catch (e) {}

        if (sheetData && nameIdx >= 0) {
          for (let r = 2; r < sheetData.length; r++) {
            const stuName = clean(sheetData[r][nameIdx]);
            let stuNis = nisIdx >= 0 ? clean(sheetData[r][nisIdx]) : '';
            const urlVal = urlIdx >= 0 ? String(sheetData[r][urlIdx] || '') : '';
            const curFname = fnameIdx >= 0 ? String(sheetData[r][fnameIdx] || '').trim() : '';
            const idMatch = urlVal.match(/\/d\/([a-zA-Z0-9_-]+)/);
            const fid = idMatch ? idMatch[1] : '';
            const sbMatch = (fid && sbByFileId[fid]) || sbByBatchAndName[`${batchPrefix.toLowerCase()}::${stuName.toLowerCase()}`];
            if (!stuNis && sbMatch && sbMatch.nis) {
              stuNis = sbMatch.nis;
              if (stuSheet && nisIdx >= 0) {
                stuSheet.getRange(r + 1, nisIdx + 1).setValue(stuNis);
                summary.sheetUpdated++;
              }
            }
            const rec = { row: r + 1, name: stuName, nis: stuNis, fid, curFname };
            if (fid) studentByFileId[fid] = rec;
            if (stuName) studentByName[stuName.toLowerCase()] = rec;
          }
        }

        const getOrCreateOldFolder = () => {
          const oldName = `${photosFolder.getName()} old`;
          const legName = `${photosFolder.getName()}-old`;
          let of = findSubfolder_(photosFolder, oldName) || findSubfolder_(photosFolder, legName);
          if (of) {
            if (of.getName() !== oldName) of.setName(oldName);
          } else {
            of = photosFolder.createFolder(oldName);
          }
          return of;
        };

        const archiveToOld = (f, baseNoExt, ext, startIdx) => {
          const oldFolder = getOrCreateOldFolder();
          let idx = Math.max(1, Number(startIdx) || 1);
          while (oldFolder.getFilesByName(`${baseNoExt} - ${idx}${ext}`).hasNext()) idx++;
          const targetName = `${baseNoExt} - ${idx}${ext}`;
          if (f.getName() !== targetName) f.setName(targetName);
          f.moveTo(oldFolder);
          return targetName;
        };

        const activeFiles = [];
        const fIt = photosFolder.getFiles();
        while (fIt.hasNext()) activeFiles.push(fIt.next());

        // Group by canonical target name to detect & resolve duplicates
        const byCanonical = {};

        activeFiles.forEach(f => {
          const fid = f.getId();
          const oldName = f.getName();
          const dotIdx = oldName.lastIndexOf('.');
          const stem = dotIdx > 0 ? oldName.slice(0, dotIdx) : oldName;
          const ext = dotIdx > 0 ? oldName.slice(dotIdx) : '.jpg';
          const archMatch = stem.match(/^(.*?)\s*[-\u2013\u2014]\s*(\d+)$/);

          const activeStu = studentByFileId[fid];
          const sbStu = sbByFileId[fid];
          if (activeStu || sbStu) {
            const stuNis = (sbStu && sbStu.nis) || (activeStu && activeStu.nis) || '';
            const stuName = (sbStu && sbStu.name) || (activeStu && activeStu.name) || clean(stem.replace(batchPrefix + ' - ', '').replace(/\s*-\s*\d+$/, ''));
            const canonical = stuNis
              ? `${batchPrefix} - ${stuNis} - ${stuName}${ext}`
              : `${batchPrefix} - ${stuName}${ext}`;
            if (oldName !== canonical) {
              f.setName(canonical);
              summary.renamedActive++;
            }
            if (activeStu && stuSheet && fnameIdx >= 0 && activeStu.curFname !== canonical) {
              stuSheet.getRange(activeStu.row, fnameIdx + 1).setValue(canonical);
              activeStu.curFname = canonical;
              summary.sheetUpdated++;
            }
            const key = canonical.toLowerCase();
            if (!byCanonical[key]) byCanonical[key] = [];
            byCanonical[key].push({ f, isLinked: true, canonical, ext, updated: f.getLastUpdated().getTime() });
            return;
          }

          if (archMatch) {
            const coreWithoutPrefix = archMatch[1].startsWith(batchPrefix + ' - ')
              ? archMatch[1].slice(batchPrefix.length + 3).trim()
              : archMatch[1].trim();
            const matchedStu = studentByName[coreWithoutPrefix.toLowerCase()]
              || sbByBatchAndName[`${batchPrefix.toLowerCase()}::${coreWithoutPrefix.toLowerCase()}`];
            const targetBase = matchedStu && matchedStu.nis
              ? `${batchPrefix} - ${matchedStu.nis} - ${matchedStu.name}`
              : archMatch[1].trim();
            archiveToOld(f, targetBase, ext, archMatch[2]);
            summary.movedToOld++;
            return;
          }

          const afterPrefix = stem.startsWith(batchPrefix + ' - ') ? stem.slice(batchPrefix.length + 3).trim() : stem.trim();
          const matchedStu = studentByName[afterPrefix.toLowerCase()]
            || sbByBatchAndName[`${batchPrefix.toLowerCase()}::${afterPrefix.toLowerCase()}`];
          let canonical = oldName;
          if (matchedStu && matchedStu.nis) {
            canonical = `${batchPrefix} - ${matchedStu.nis} - ${matchedStu.name}${ext}`;
            if (oldName !== canonical) {
              f.setName(canonical);
              summary.renamedActive++;
            }
          }
          const key = canonical.toLowerCase();
          if (!byCanonical[key]) byCanonical[key] = [];
          byCanonical[key].push({ f, isLinked: false, canonical, ext, updated: f.getLastUpdated().getTime() });
        });

        // Deduplicate any group with > 1 file sharing the same canonical name
        Object.keys(byCanonical).forEach(k => {
          const group = byCanonical[k];
          if (group.length <= 1) return;
          group.sort((a, b) => {
            if (a.isLinked !== b.isLinked) return a.isLinked ? -1 : 1;
            return b.updated - a.updated;
          });
          for (let i = 1; i < group.length; i++) {
            const dup = group[i];
            const dotIdx = dup.canonical.lastIndexOf('.');
            const baseNoExt = dotIdx > 0 ? dup.canonical.slice(0, dotIdx) : dup.canonical;
            const archivedName = archiveToOld(dup.f, baseNoExt, dup.ext, 1);
            summary.dedupedToOld++;
            if (summary.details.length < 30) summary.details.push(`DEDUPE: ${dup.canonical} -> old/${archivedName}`);
          }
        });
      }
    }
  });

  return summary;
}

/**
 * Trash the 4 old flat Spreadsheets and old TopsCore_Photos folder
 */
function handleCleanupLegacy_() {
  const root = getRootFolder_();
  const trashed = [];
  ['CEC-Members', 'CEC-Alumni', 'TOP-Students', 'TOP-Alumni'].forEach(name => {
    const it = root.getFilesByName(name);
    while (it.hasNext()) {
      const f = it.next();
      f.setTrashed(true);
      trashed.push(name);
    }
  });
  const oldPhotos = root.getFoldersByName('TopsCore_Photos');
  while (oldPhotos.hasNext()) {
    const fld = oldPhotos.next();
    fld.setTrashed(true);
    trashed.push('TopsCore_Photos/');
  }
  return { ok: true, trashed };
}

function handleUpsertAttendance_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const batchName = body.batch || (body.rows?.[0]?.batch) || 'General';
  const progName = body.program || (inst === 'CEC' ? 'Camp' : 'General');
  const { ss } = getOrCreateBatchSpreadsheet_(inst, progName, batchName);
  const def = getBatchTabDefinitions(inst === 'CEC').find(d => d.name === 'Daily Attendance');
  const sheet = apply2TierTabFormat_(ss, def);

  const data = sheet.getDataRange().getValues();
  const meetingNum = Math.max(1, Math.min(24, Number(body.meetingNumber || 1)));
  const dayKey = 'D' + (meetingNum < 10 ? '0' + meetingNum : String(meetingNum));
  const dayColIdx = def.keys.indexOf(dayKey);
  const rowMap = {};
  for (let r = 2; r < data.length; r++) {
    const k = String(data[r][0] || '').trim();
    if (k) rowMap[k] = r + 1;
  }

  const statusCode = st => {
    const s = String(st || '').toUpperCase();
    if (s === 'PRESENT' || s.indexOf('PRESENT') === 0 || s === 'LATE' || s === 'P') return 'P';
    if (s === 'EXCUSED' || s === 'E') return 'E';
    if (s === 'SICK' || s === 'S') return 'S';
    if (s === 'ABSENT' || s === 'ALPHA' || s === 'A') return 'A';
    return '';
  };

  let inserted = 0;
  let updated = 0;
  const className = String(body.className || '').trim();
  const tutorName = String(body.tutorName || '').trim();
  const tutorColIdx = def.keys.indexOf('Tutor') + 1;
  const d01Col = colLetterOf_(def.keys, 'D01');
  const d24Col = colLetterOf_(def.keys, 'D24');
  const pCol = colLetterOf_(def.keys, 'P');
  const eCol = colLetterOf_(def.keys, 'E');
  const sCol = colLetterOf_(def.keys, 'S');
  const aCol = colLetterOf_(def.keys, 'A');

  (body.rows || []).forEach(item => {
    const sid = String(item.student_id || '').trim();
    if (!sid) return;
    const compositeId = sid + '::' + className;
    const code = statusCode(item.status);
    const targetRow = rowMap[compositeId];
    if (targetRow) {
      sheet.getRange(targetRow, dayColIdx + 1).setValue(code);
      if (tutorName && tutorColIdx > 0) sheet.getRange(targetRow, tutorColIdx).setValue(tutorName);
      updated++;
    } else {
      const nextRow = Math.max(3, sheet.getLastRow() + 1);
      const newRow = def.keys.map(k => {
        if (k === 'id') return compositeId;
        if (k === 'student_id') return sid;
        if (k === 'Level') return item.level ?? '';
        if (k === 'Batch') return item.batch || batchName;
        if (k === 'Student Name') return item.name || '';
        if (k === 'Class Name') return className;
        if (k === 'Tutor') return tutorName;
        if (k === dayKey) return code;
        if (k === 'P') return `=COUNTIF(${d01Col}${nextRow}:${d24Col}${nextRow},"P")`;
        if (k === 'E') return `=COUNTIF(${d01Col}${nextRow}:${d24Col}${nextRow},"E")`;
        if (k === 'S') return `=COUNTIF(${d01Col}${nextRow}:${d24Col}${nextRow},"S")`;
        if (k === 'A') return `=COUNTIF(${d01Col}${nextRow}:${d24Col}${nextRow},"A")`;
        if (k === 'Rate') return `=IF((${pCol}${nextRow}+${eCol}${nextRow}+${sCol}${nextRow}+${aCol}${nextRow})=0,0,ROUND(${pCol}${nextRow}/(${pCol}${nextRow}+${eCol}${nextRow}+${sCol}${nextRow}+${aCol}${nextRow})*100,1))`;
        return '';
      });
      sheet.getRange(nextRow, 1, 1, def.keys.length).setValues([newRow]);
      rowMap[compositeId] = nextRow;
      inserted++;
    }
  });
  return { ok: true, institution: inst, day: dayKey, inserted, updated };
}

function handleGetAttendance_(body) {
  let ss = null;
  if (body.spreadsheetId) {
    ss = SpreadsheetApp.openById(String(body.spreadsheetId).trim());
  } else {
    const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
    const batchName = body.batch || 'General';
    const progName = body.program || (inst === 'CEC' ? 'Camp' : 'General');
    ss = getOrCreateBatchSpreadsheet_(inst, progName, batchName).ss;
  }
  if (!ss) return { ok: false, error: 'Spreadsheet not found', rows: [] };

  const rows = [];
  const dailySheet = ss.getSheetByName('Daily Attendance');
  if (dailySheet) {
    const vals = dailySheet.getDataRange().getValues();
    if (vals.length > 2) {
      const hdrs = vals[1].map(h => String(h || '').trim());
      const nameIdx = hdrs.indexOf('Student Name');
      const clsIdx = hdrs.indexOf('Class Name');
      const sidIdx = hdrs.indexOf('student_id');
      for (let r = 2; r < vals.length; r++) {
        const row = vals[r];
        const sName = nameIdx >= 0 ? String(row[nameIdx] || '').trim() : '';
        const cName = clsIdx >= 0 ? String(row[clsIdx] || '').trim() : '';
        const sid = sidIdx >= 0 ? String(row[sidIdx] || '').trim() : '';
        if (!sName && !sid) continue;
        hdrs.forEach((h, colIdx) => {
          const m = h.match(/^Day\s*0?(\d+)$/i) || h.match(/^D0?(\d+)$/i);
          if (!m) return;
          const mNum = parseInt(m[1], 10);
          const rawCode = String(row[colIdx] || '').trim().toUpperCase();
          if (!rawCode) return;
          const status = rawCode === 'P' ? 'PRESENT'
            : rawCode === 'E' ? 'EXCUSED'
            : rawCode === 'S' ? 'SICK'
            : rawCode === 'A' ? 'ABSENT'
            : '';
          if (status) {
            rows.push({ student_id: sid, name: sName, className: cName, meetingNumber: mNum, status });
          }
        });
      }
    }
  }

  if (rows.length === 0) {
    const candidateSheets = ss.getSheets().filter(sh => /jurnal|absen|kehadiran|attendance/i.test(sh.getName()));
    const targetSheets = candidateSheets.length > 0 ? candidateSheets : ss.getSheets();
    targetSheets.forEach(sh => {
      const vals = sh.getDataRange().getValues();
      if (vals.length < 2) return;
      let hdrRowIdx = -1;
      let nameCol = -1;
      let nisCol = -1;
      let classCol = -1;
      let meetingCols = [];
      for (let r = 0; r < Math.min(10, vals.length); r++) {
        const rowNorm = vals[r].map(c => String(c || '').trim().toUpperCase());
        const nIdx = rowNorm.findIndex(c => c === 'NAMA' || c === 'STUDENT NAME' || c === 'FULL NAME' || c === 'NAME');
        const mCols = [];
        rowNorm.forEach((c, idx) => {
          const mm = c.match(/^(?:M|D|DAY|PERTEMUAN|MEETING)\s*0?(\d{1,2})$/i) || (/^\d{1,2}$/.test(c) ? [c, c] : null);
          if (mm) {
            const num = parseInt(mm[1], 10);
            if (num >= 1 && num <= 24) mCols.push({ col: idx, meetingNumber: num });
          }
        });
        if (nIdx >= 0 && mCols.length > 0) {
          hdrRowIdx = r;
          nameCol = nIdx;
          nisCol = rowNorm.findIndex(c => c === 'NIS' || c === 'STUDENT ID');
          classCol = rowNorm.findIndex(c => c === 'MATERI' || c === 'CLASS NAME' || c === 'CLASS' || c === 'SUBJECT' || c === 'MATA PELAJARAN' || c === 'KELAS');
          meetingCols = mCols;
          break;
        }
      }
      if (hdrRowIdx < 0) return;
      for (let r = hdrRowIdx + 1; r < vals.length; r++) {
        const row = vals[r];
        const sName = String(row[nameCol] || '').trim();
        if (!sName) continue;
        const nis = nisCol >= 0 ? String(row[nisCol] || '').trim() : '';
        const cName = classCol >= 0 ? String(row[classCol] || '').trim() : (body.className || sh.getName());
        meetingCols.forEach(mc => {
          const cellVal = row[mc.col];
          let status = '';
          if (typeof cellVal === 'boolean') {
            status = cellVal ? 'ABSENT' : 'PRESENT';
          } else {
            const sv = String(cellVal ?? '').trim().toUpperCase();
            if (!sv) return;
            if (sv === 'TRUE' || sv === '❌' || sv === 'X' || sv === 'A' || sv === 'ALPHA' || sv === 'ABSENT') status = 'ABSENT';
            else if (sv === 'FALSE' || sv === '✓' || sv === '✔' || sv === 'P' || sv === 'PRESENT') status = 'PRESENT';
            else if (sv === 'E' || sv === 'EXCUSED' || sv === 'I' || sv === 'IZIN') status = 'EXCUSED';
            else if (sv === 'S' || sv === 'SICK' || sv === 'SAKIT') status = 'SICK';
          }
          if (status) {
            rows.push({ nis, name: sName, className: cName, materi: cName, meetingNumber: mc.meetingNumber, status });
          }
        });
      }
    });
  }

  return { ok: true, rows };
}

function handleUpsertGrades_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const step = Number(body.stepLevel || 1);
  const tabName = inst === 'TOP' ? 'Grades' : (step === 2 ? '2nd Step Grades' : (step === 3 ? '3rd Step Grades' : '1st Step Grades'));
  const def = getBatchTabDefinitions(inst === 'CEC').find(d => d.name === tabName);
  const keys = def.keys;

  const groups = {};
  (body.rows || []).forEach(item => {
    const prog = String(item.program || (inst === 'CEC' ? 'Camp' : 'General')).trim();
    const batch = String(item.batch || 'General').trim();
    const gKey = prog + '::' + batch;
    if (!groups[gKey]) groups[gKey] = { prog, batch, items: [] };
    groups[gKey].items.push(item);
  });

  let inserted = 0;
  let updated = 0;
  Object.keys(groups).forEach(gKey => {
    const g = groups[gKey];
    const { ss } = getOrCreateBatchSpreadsheet_(inst, g.prog, g.batch);
    const sheet = apply2TierTabFormat_(ss, def);

    g.items.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    const data = sheet.getDataRange().getValues();
    const rowMap = {};
    for (let r = 2; r < data.length; r++) {
      const k = String(data[r][0] || '').trim();
      if (k) rowMap[k] = r + 1;
    }

    g.items.forEach(item => {
      const sid = String(item.student_id || '').trim();
      if (!sid) return;
      const fields = resolveGradeFields_(item.fields || {}, inst, step);
      const progCol = colLetterOf_(keys, 'Program');
      const targetRow = rowMap[sid];
      if (targetRow) {
        const rawExisting = data[targetRow - 1] ? data[targetRow - 1] : [];
        const existing = keys.map((k, i) => (fields[k] !== undefined ? fields[k] : (rawExisting[i] !== undefined ? rawExisting[i] : '')));
        keys.forEach((k, i) => {
          if (inst === 'TOP' && k === 'Certificate No' && !existing[i]) {
            existing[i] = `=IF(INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))="","","TOP/M/"&UPPER(LEFT(${progCol}${targetRow},3))&"."&INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
          }
        });
        sheet.getRange(targetRow, 1, 1, keys.length).setValues([existing]);
        updated++;
      } else {
        const nextRow = Math.max(3, sheet.getLastRow() + 1);
        const newRow = keys.map(k => {
          if (k === 'student_id') return sid;
          if (k === 'Program') return item.program || '';
          if (k === 'Level') return item.level ?? '';
          if (k === 'Batch') return item.batch || '';
          if (k === 'Student Name') return item.name || '';
          if (inst === 'TOP' && k === 'Certificate No') {
            return `=IF(INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))="","","TOP/M/"&UPPER(LEFT(${progCol}${nextRow},3))&"."&INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
          }
          return fields[k] !== undefined ? fields[k] : '';
        });
        sheet.getRange(nextRow, 1, 1, keys.length).setValues([newRow]);
        rowMap[sid] = nextRow;
        inserted++;
      }
    });
  });

  return { ok: true, institution: inst, tab: tabName, inserted, updated };
}

function resolveGradeFields_(rawFields, inst, step) {
  const out = {};
  const isTop = String(inst || 'CEC').toUpperCase() === 'TOP';
  const stepNum = Number(step || 1);
  Object.keys(rawFields || {}).forEach(k => {
    const v = rawFields[k];
    out[k] = v;
    if (isTop) {
      const tm = String(k).match(/^(Vocab|Grammar|Speaking|Practice|General)\s*(.*)$/i);
      if (tm) {
        const subj = tm[1].toLowerCase();
        const rest = String(tm[2] || '').toUpperCase();
        if (subj === 'vocab') out['Vocab Score'] = v;
        else if (subj === 'grammar') out['Grammar Score'] = v;
        else if (subj === 'practice' || subj === 'general' || rest.indexOf('PRACTICE') >= 0) out['Practice Score'] = v;
        else if (subj === 'speaking') out['Speaking Score'] = v;
      }
      return;
    }
    const m = String(k).match(/^(Vocab|Story|Grammar|Speaking|GFS|Pronunciation|Basic)\s+(PT|EX-?[1-4]|PRACTICE|EXAM)$/i);
    if (m) {
      const subj = m[1].toLowerCase();
      const slot = m[2].toUpperCase().replace(/^EX(\d)$/, 'EX-$1');
      if (slot === 'PT') {
        if (stepNum === 2) {
          out['PT Step 2'] = v;
        } else {
          if (subj === 'speaking') out['PT Interview'] = v;
          else if (subj === 'vocab') out['PT Vocab'] = v;
          else if (subj === 'grammar') out['PT Grammar'] = v;
        }
      } else if (subj === 'vocab' && slot === 'EXAM') {
        out['Vocab Exam'] = v;
      } else if (subj === 'vocab' && /^EX-[1-4]$/.test(slot)) {
        out['Vocab Week ' + slot.slice(3)] = v;
      } else {
        const capSubj = subj === 'gfs' ? 'GFS' : subj.charAt(0).toUpperCase() + subj.slice(1);
        out[capSubj + ' ' + slot] = v;
      }
    }
  });
  return out;
}

function reverseGradeSheetKey_(sheetKey) {
  const s = String(sheetKey || '').trim();
  if (s === 'Vocab Score') return { subject_code: 'VOCABULARY', exam_key: 'EX1' };
  if (s === 'Grammar Score') return { subject_code: 'GRAMMAR', exam_key: 'EX1' };
  if (s === 'Speaking Score') return { subject_code: 'SPEAKING', exam_key: 'EX1' };
  if (s === 'Practice Score') return { subject_code: 'SPEAKING', exam_key: 'PRACTICE', alt_subject: 'GENERAL' };
  if (s === 'PT Interview') return { subject_code: 'SPEAKING', exam_key: 'PT' };
  if (s === 'PT Vocab') return { subject_code: 'VOCABULARY', exam_key: 'PT' };
  if (s === 'PT Grammar') return { subject_code: 'GRAMMAR', exam_key: 'PT' };
  if (s === 'PT Step 2') return { subject_code: 'SPEAKING', exam_key: 'PT' };
  if (s === 'Vocab Exam') return { subject_code: 'VOCABULARY', exam_key: 'EXAM' };
  const vw = s.match(/^Vocab Week ([1-4])$/);
  if (vw) return { subject_code: 'VOCABULARY', exam_key: 'EX' + vw[1] };
  const ex = s.match(/^(Story|Grammar|Speaking|GFS|Pronunciation|Basic)\s+EX-([1-4])$/);
  if (ex) {
    const subjMap = { Story: 'STORYTELLING', Grammar: 'GRAMMAR', Speaking: 'SPEAKING', GFS: 'GFS', Pronunciation: 'PRONUNCIATION', Basic: 'BASIC' };
    return { subject_code: subjMap[ex[1]] || ex[1].toUpperCase(), exam_key: 'EX' + ex[2] };
  }
  return null;
}

function getTargetScoreForGrade_(inst, step, subjectCode, examKey) {
  if (inst === 'TOP') return 100;
  const s = Number(step || 1);
  if (subjectCode === 'STORYTELLING') return 5;
  if (subjectCode === 'BASIC') return 100;
  if (subjectCode === 'GFS') return 20;
  if (subjectCode === 'PRONUNCIATION' || subjectCode === 'SPEAKING') return 25;
  if (subjectCode === 'GRAMMAR') {
    if (s === 2) return 30;
    if (s === 3) return 15;
    if (examKey === 'PT') return 25;
    if (examKey === 'EX1') return 15;
    return 20;
  }
  if (subjectCode === 'VOCABULARY') {
    if (examKey === 'PT') return s === 1 ? 30 : 50;
    if (examKey === 'EXAM') return 100;
    if (s === 2) return ({ EX1: 120, EX2: 280, EX3: 440, EX4: 600 })[examKey] || 100;
    if (s === 3) return ({ EX1: 150, EX2: 400, EX3: 650, EX4: 800 })[examKey] || 100;
    return ({ EX1: 90, EX2: 210, EX3: 300, EX4: 450 })[examKey] || 100;
  }
  return 100;
}

function readGradesFromSheet_(ss, inst, step, wantIds, hasIdFilter, wantSubj) {
  const tabName = inst === 'TOP' ? 'Grades' : (step === 2 ? '2nd Step Grades' : (step === 3 ? '3rd Step Grades' : '1st Step Grades'));
  const def = getBatchTabDefinitions(inst === 'CEC').find(d => d.name === tabName);
  if (!def) return [];
  const keys = def.keys;
  const sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() < 3) return [];
  if (tabName === '1st Step Grades' && migrate1stStepBasicColsIfNeeded_(sheet)) {
    apply2TierTabFormat_(ss, def);
  }

  const data = sheet.getDataRange().getValues();
  const rows = [];
  for (let r = 2; r < data.length; r++) {
    const sid = String(data[r][0] || '').trim();
    if (!sid || (hasIdFilter && !wantIds[sid])) continue;
    keys.forEach((k, idx) => {
      const val = data[r][idx];
      if (val === '' || val === null || val === undefined) return;
      const numVal = Number(val);
      if (isNaN(numVal)) return;
      const mapped = reverseGradeSheetKey_(k);
      if (!mapped) return;
      const matchedSubject = (wantSubj && mapped.alt_subject === wantSubj) ? mapped.alt_subject : mapped.subject_code;
      if (wantSubj && matchedSubject !== wantSubj) return;
      const targetScore = getTargetScoreForGrade_(inst, step, matchedSubject, mapped.exam_key);
      const pct = targetScore > 0 ? Math.min(100, Math.round((numVal / targetScore) * 10000) / 100) : numVal;
      const examType = mapped.exam_key === 'PT'
        ? 'DIAGNOSTIC'
        : (mapped.exam_key === 'PRACTICE'
            ? 'PRACTICE'
            : ((matchedSubject === 'STORYTELLING' || (matchedSubject === 'VOCABULARY' && /^EX[1-4]$/.test(mapped.exam_key))) ? 'WEEKLY_DEPOSIT' : 'PERIODIC_EXAM'));
      rows.push({
        student_id: sid,
        step_level: step,
        subject_code: matchedSubject,
        exam_key: mapped.exam_key,
        exam_type: examType,
        raw_score: numVal,
        target_score: targetScore,
        percentage: pct
      });
    });
  }
  return rows;
}

function handleGetGrades_(body) {
  const wantSubj = body.subjectCode ? String(body.subjectCode).toUpperCase() : '';
  const groups = Array.isArray(body.batchGroups) && body.batchGroups.length > 0
    ? body.batchGroups
    : [{
        institution: body.institution || 'CEC',
        program: body.program,
        batch: body.batch,
        stepLevel: body.stepLevel,
        studentIds: body.studentIds
      }];

  const allRows = [];
  groups.forEach(g => {
    const inst = String(g.institution || body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
    const prog = String(g.program || (inst === 'CEC' ? 'Camp' : 'General')).trim();
    const batch = String(g.batch || '').trim();
    if (!batch) return;

    const wantIds = {};
    (g.studentIds || body.studentIds || []).forEach(id => { wantIds[String(id)] = true; });
    const hasIdFilter = Object.keys(wantIds).length > 0;
    const ss = findBatchSpreadsheetIfExists_(inst, prog, batch);
    if (!ss) return;
    const stepsToRead = (inst === 'CEC' && (body.allSteps || (!g.stepLevel && !body.stepLevel)))
      ? [1, 2, 3]
      : [Number(g.stepLevel || body.stepLevel || 1)];

    stepsToRead.forEach(step => {
      const part = readGradesFromSheet_(ss, inst, step, wantIds, hasIdFilter, wantSubj);
      for (let i = 0; i < part.length; i++) allRows.push(part[i]);
    });
  });

  return { ok: true, rows: allRows };
}

function handleDeleteGrade_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const step = Number(body.stepLevel || 1);
  const tabName = inst === 'TOP' ? 'Grades' : (step === 2 ? '2nd Step Grades' : (step === 3 ? '3rd Step Grades' : '1st Step Grades'));
  const def = getBatchTabDefinitions(inst === 'CEC').find(d => d.name === tabName);
  if (!def) return { ok: true };
  const keys = def.keys;
  const prog = String(body.program || (inst === 'CEC' ? 'Camp' : 'General')).trim();
  const batch = String(body.batch || '').trim();
  if (!batch) return { ok: true };

  const ss = findBatchSpreadsheetIfExists_(inst, prog, batch);
  if (!ss) return { ok: true };
  const sheet = ss.getSheetByName(tabName);
  if (!sheet || sheet.getLastRow() < 3) return { ok: true };

  const mapped = resolveGradeFields_({ [String(body.field || '')]: '' }, inst, step);
  const targetCols = [];
  keys.forEach((k, idx) => { if (Object.prototype.hasOwnProperty.call(mapped, k)) targetCols.push(idx + 1); });
  if (targetCols.length === 0) return { ok: true };

  const data = sheet.getDataRange().getValues();
  const sidTarget = String(body.student_id || '').trim();
  for (let r = 2; r < data.length; r++) {
    if (String(data[r][0] || '').trim() === sidTarget) {
      targetCols.forEach(colIdx => sheet.getRange(r + 1, colIdx).clearContent());
      break;
    }
  }
  return { ok: true, institution: inst, tab: tabName };
}

function handleUpsertFinalEvaluation_(body) {
  const def = getBatchTabDefinitions(true).find(d => d.name === 'Final Evaluation');
  const keys = def.keys;
  let inserted = 0;
  let updated = 0;

  (body.rows || []).forEach(item => {
    const sid = String(item.student_id || '').trim();
    if (!sid) return;
    const { ss } = getOrCreateBatchSpreadsheet_('CEC', item.program || 'Camp', item.batch || 'General');
    const sheet = apply2TierTabFormat_(ss, def);
    const data = sheet.getDataRange().getValues();
    let targetRow = null;
    for (let r = 2; r < data.length; r++) {
      if (String(data[r][0] || '').trim() === sid) { targetRow = r + 1; break; }
    }
    const fields = item.fields || {};
    if (targetRow) {
      const existing = data[targetRow - 1].slice();
      keys.forEach((k, i) => {
        if (fields[k] !== undefined) existing[i] = fields[k];
        if (k === 'Certificate No' && !existing[i]) {
          existing[i] = `=IF(INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))="","","CEC/M/C."&INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
        }
      });
      sheet.getRange(targetRow, 1, 1, keys.length).setValues([existing]);
      updated++;
    } else {
      const nextRow = Math.max(3, sheet.getLastRow() + 1);
      const newRow = keys.map(k => {
        if (k === 'student_id') return sid;
        if (k === 'Level') return item.level ?? '';
        if (k === 'Batch') return item.batch || '';
        if (k === 'Student Name') return item.name || '';
        if (k === 'Certificate No') {
          return `=IF(INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))="","","CEC/M/C."&INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
        }
        return fields[k] !== undefined ? fields[k] : '';
      });
      sheet.getRange(nextRow, 1, 1, keys.length).setValues([newRow]);
      inserted++;
    }
  });
  return { ok: true, tab: 'Final Evaluation', inserted, updated };
}

function handleUpsertVocab_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const def = getBatchTabDefinitions(inst === 'CEC').find(d => d.name === 'Vocab Daily & Weekly');
  const keys = def.keys;
  let inserted = 0;
  let updated = 0;

  (body.rows || []).forEach(item => {
    const sid = String(item.student_id || '').trim();
    const rowId = String(item.id || `${sid}::W${item.week || 1}::${item.topic || ''}`);
    if (!rowId) return;
    const { ss } = getOrCreateBatchSpreadsheet_(inst, item.program || (inst === 'CEC' ? 'Camp' : 'General'), item.batch || 'General');
    const sheet = apply2TierTabFormat_(ss, def);
    const data = sheet.getDataRange().getValues();
    let targetRow = null;
    for (let r = 2; r < data.length; r++) {
      if (String(data[r][0] || '').trim() === rowId) { targetRow = r + 1; break; }
    }
    const fields = item.fields || {};
    if (targetRow) {
      const existing = data[targetRow - 1].slice();
      keys.forEach((k, i) => { if (fields[k] !== undefined) existing[i] = fields[k]; });
      sheet.getRange(targetRow, 1, 1, keys.length).setValues([existing]);
      updated++;
    } else {
      const nextRow = Math.max(3, sheet.getLastRow() + 1);
      const wr1Col = colLetterOf_(keys, 'Words R1');
      const wr7Col = colLetterOf_(keys, 'Words R7');
      const pr1Col = colLetterOf_(keys, 'Phrases R1');
      const pr7Col = colLetterOf_(keys, 'Phrases R7');
      const newRow = keys.map(k => {
        if (k === 'id') return rowId;
        if (k === 'student_id') return sid;
        if (k === 'Level') return item.level ?? '';
        if (k === 'Batch') return item.batch || '';
        if (k === 'Student Name') return item.name || '';
        if (k === 'Week') return item.week ? ('Week ' + item.week) : '';
        if (k === 'Topic') return item.topic || '';
        if (k === 'Words Passed') return `=COUNTIF(${wr1Col}${nextRow}:${wr7Col}${nextRow},">=70")`;
        if (k === 'Phrases Passed') return `=COUNTIF(${pr1Col}${nextRow}:${pr7Col}${nextRow},">=70")`;
        return fields[k] !== undefined ? fields[k] : '';
      });
      sheet.getRange(nextRow, 1, 1, keys.length).setValues([newRow]);
      inserted++;
    }
  });
  return { ok: true, institution: inst, tab: 'Vocab Daily & Weekly', inserted, updated };
}

function handleSyncThemeColors_(theme) {
  const headerBg = theme.headerBg || LIGHT_THEME.HEADER_BG;
  const headerText = theme.headerText || LIGHT_THEME.HEADER_TEXT;
  const props = PropertiesService.getScriptProperties().getProperties();
  let updated = 0;
  Object.keys(props).forEach(k => {
    if (k.startsWith('SS_BATCH_') || k.startsWith('SS_MASTER_')) {
      try {
        const ss = SpreadsheetApp.openById(props[k]);
        ss.getSheets().forEach(sheet => {
          const lastCol = Math.max(1, sheet.getLastColumn());
          sheet.getRange(1, 1, 1, lastCol).setBackground(headerBg).setFontColor(headerText);
        });
        updated++;
      } catch (_) {}
    }
  });
  return { ok: true, updatedSpreadsheets: updated };
}

function handleArchiveAttemptAnswers_(body) {
  const rootFolder = getRootFolder_();
  const archiveFolder = getOrCreateSubfolder_(rootFolder, 'Attempt_Archives');
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const fileName = clean(body.fileName || ('Attempt_Archive_' + Date.now() + '.json'));
  const content = JSON.stringify(body.records || []);
  const existingFiles = archiveFolder.getFilesByName(fileName);
  while (existingFiles.hasNext()) existingFiles.next().setTrashed(true);
  const file = archiveFolder.createFile(fileName, content, MimeType.PLAIN_TEXT);
  return { ok: true, fileId: file.getId(), fileName: file.getName(), count: (body.records || []).length };
}

function handleFetchExternalXlsx_(body) {
  const spreadsheetId = String(body && body.spreadsheetId ? body.spreadsheetId : '').replace(/[^a-zA-Z0-9-_]/g, '');
  if (!spreadsheetId) return { ok: false, error: 'Missing spreadsheetId' };
  const url = 'https://docs.google.com/spreadsheets/d/' + spreadsheetId + '/export?format=xlsx';
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  const code = resp.getResponseCode();
  if (code < 200 || code >= 300) {
    return { ok: false, error: 'HTTP ' + code + ' fetching spreadsheet export' };
  }
  const bytes = resp.getContent();
  return { ok: true, base64: Utilities.base64Encode(bytes) };
}

function handlePushCampSheetValues_(body) {
  const spreadsheetId = String(body && body.spreadsheetId ? body.spreadsheetId : '').replace(/[^a-zA-Z0-9-_]/g, '');
  if (!spreadsheetId) return { ok: false, error: 'Missing spreadsheetId' };
  const ss = SpreadsheetApp.openById(spreadsheetId);
  const normText = (v) => String(v == null ? '' : v)
    .replace(/\s+/g, ' ').trim().toUpperCase()
    .replace(/PRONOUNCIATION/g, 'PRONUNCIATION')
    .replace(/VOCABULLARY/g, 'VOCABULARY')
    .replace(/CONPREHENSION/g, 'COMPREHENSION');
  const normNis = (v) => String(v == null ? '' : v).replace(/[^a-zA-Z0-9]/g, '').trim();
  const normName = (v) => String(v == null ? '' : v).replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();

  const subjCanon = (raw) => {
    const n = normText(raw);
    if (!n) return null;
    if (n.indexOf('VOCAB') >= 0) return 'Vocab';
    if (n.indexOf('GRAMMAR') >= 0) return 'Grammar';
    if (n.indexOf('BASIC') >= 0) return 'Basic';
    if (n === 'GFS' || n.indexOf('GRAMMAR FOR SPEAKING') >= 0) return 'GFS';
    if (n.indexOf('PRONUNCIATION') >= 0) return 'Pronunciation';
    if (n.indexOf('SPEAKING') >= 0) return 'Speaking';
    return null;
  };
  const slotCanon = (raw) => {
    const s = normText(raw);
    if (!s) return null;
    if (s === 'PT' || s === 'PRE-TEST' || s === 'PRETEST') return 'PT';
    if (s === 'PRACTICE' || s === 'PRAC') return 'Practice';
    if (s === '1' || s === 'EX1' || s === 'EX-1') return 'EX1';
    if (s === '2' || s === 'EX2' || s === 'EX-2') return 'EX2';
    if (s === '3' || s === 'EX3' || s === 'EX-3') return 'EX3';
    if (s === '4' || s === 'EX4' || s === 'EX-4') return 'EX4';
    return null;
  };

  let updatedCells = 0;
  let matchedRows = 0;
  const rowsByStep = body.rowsByStep || {};

  // 1. Update NILAI TUTOR MATERI
  const nilaiSheet = ss.getSheets().find(sh => normText(sh.getName()).indexOf('NILAI TUTOR MATERI') >= 0);
  if (nilaiSheet) {
    const range = nilaiSheet.getDataRange();
    const values = range.getValues();
    const formulas = range.getFormulas();
    let currentStep = 1;

    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      const probe = row.slice(0, 5).map(normText).join(' ');
      const stepMatch = probe.match(/\b(1ST|2ND|3RD)\s*STEP\b/);
      if (stepMatch) {
        currentStep = stepMatch[1] === '1ST' ? 1 : (stepMatch[1] === '2ND' ? 2 : 3);
        continue;
      }
      const normRow = row.map(normText);
      const nisCol = normRow.findIndex(c => c === 'NIS' || c === 'NO. INDUK');
      const nameCol = normRow.findIndex(c => c === 'NAMA' || c === 'NAMA PESERTA');
      if (nisCol < 0 || nameCol < 0) continue;

      const subRow = values[i + 1] || [];
      const colMap = {};
      let activeSubj = null;
      const maxCols = Math.max(row.length, subRow.length);
      for (let c = Math.max(nisCol, nameCol) + 1; c < maxCols; c++) {
        if (normText(row[c]) === 'TOTAL') { activeSubj = null; continue; }
        const detected = subjCanon(row[c]);
        if (detected) activeSubj = detected;
        if (!activeSubj) continue;
        const sl = slotCanon(subRow[c]);
        if (!sl) continue;
        colMap[activeSubj + ' ' + sl] = c;
      }

      const stepPayload = rowsByStep[String(currentStep)] || [];
      const byNis = {};
      const byName = {};
      stepPayload.forEach(p => {
        const pn = normNis(p.nis);
        const pm = normName(p.name);
        if (pn) byNis[pn] = p;
        if (pm) byName[pm] = p;
      });

      let dataStart = i + 2;
      if ((values[i + 2] || []).slice(0, 3).every(v => String(v == null ? '' : v).trim() === '')) {
        dataStart = i + 3;
      }
      for (let rIdx = dataStart; rIdx < values.length; rIdx++) {
        const dr = values[rIdx];
        const rProbe = dr.slice(0, 5).map(normText).join(' ');
        if (/\b(1ST|2ND|3RD)\s*STEP\b/.test(rProbe)) { i = rIdx - 1; break; }
        const rNis = normNis(dr[nisCol]);
        const rName = normName(dr[nameCol]);
        if (!rName) {
          if (rIdx + 2 < values.length && !values[rIdx + 1][nameCol] && !values[rIdx + 2][nameCol]) { i = rIdx; break; }
          continue;
        }
        const stu = (rNis && byNis[rNis]) || byName[rName];
        if (!stu || !stu.values) continue;
        matchedRows++;
        Object.keys(stu.values).forEach(label => {
          const cIdx = colMap[label];
          if (cIdx === undefined) return;
          if (formulas[rIdx] && formulas[rIdx][cIdx]) return; // Never overwrite formulas
          const newVal = stu.values[label];
          if (newVal === '' || newVal === null || newVal === undefined) return;
          if (values[rIdx][cIdx] !== newVal) {
            nilaiSheet.getRange(rIdx + 1, cIdx + 1).setValue(newVal);
            updatedCells++;
          }
        });
        if (rIdx === values.length - 1) i = rIdx;
      }
    }
  }

  return { ok: true, updatedCells, matchedRows };
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
