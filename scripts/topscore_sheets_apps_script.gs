/**
 * TopsCore LMS — Google Drive & Google Sheets Master Setup + Web App API
 * Phase 1 (Non-Destructive)
 *
 * Cara Pakai:
 * 1. Buka https://script.google.com -> New Project -> tempel seluruh isi file ini.
 * 2. Jalankan fungsi `setupTopsCoreDrive()` sekali (klik Run & beri izin akses Drive/Sheets).
 *    - Otomatis membuat folder `TopsCore_LMS/` + `TopsCore_Photos/CEC` & `TOP`
 *    - Otomatis membuat 4 file: `CEC-Members`, `CEC-Alumni`, `TOP-Students`, `TOP-Alumni`
 *    - Mengisi seluruh tab, header Tema Light (#1e293b), warna tab ABCD, kolom tersembunyi, dan rumus otomatis.
 * 3. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * 4. Set Script Property `TOPSCORE_API_SECRET` untuk keamanan endpoint.
 */

const TOPSCORE_FOLDER_NAME = 'TopsCore Database';
const PHOTOS_FOLDER_NAME = 'TopsCore_Photos';

const FILE_NAMES = {
  CEC_ACTIVE: 'CEC-Members',
  CEC_ALUMNI: 'CEC-Alumni',
  TOP_ACTIVE: 'TOP-Students',
  TOP_ALUMNI: 'TOP-Alumni'
};

const LIGHT_THEME = {
  HEADER_BG: '#1e293b',
  HEADER_TEXT: '#f8fafc',
  ROW_EVEN: '#ffffff',
  ROW_ODD: '#f1f5f9',
  PILLAR_A: '#ff2d87', // Admin / Attendance / Schedule / English Area
  PILLAR_B: '#FF8C00', // Batch / Students
  PILLAR_C: '#95FF00', // Class / Grades / Vocab
  PILLAR_D: '#38bdf8'  // Data / Tutors / Audit
};

/**
 * Definisi Tab untuk File Aktif (CEC-Members & TOP-Students)
 */
function getTabDefinitions(isCec, isAlumni) {
  const tabs = [
    {
      name: 'Students',
      color: LIGHT_THEME.PILLAR_B,
      freezeRows: 1,
      freezeCols: 9,
      // Hide technical/noisy columns for a clean admin view:
      // id(1), institution(3), batch_joined_at(6), photo_url(11), photo_filename(12), photo_status(13),
      // is_active(26), is_repeat(28), original_batch(29), pin_hash(30), created_at(31), updated_at(32), deleted_at(33)
      hiddenCols: [1, 3, 6, 11, 12, 13, 26, 28, 29, 30, 31, 32, 33],
      headers: [
        'id', 'nis', 'institution', 'program', 'batch', 'batch_joined_at', 'level',
        'photo_preview', 'name', 'nickname', 'photo_url', 'photo_filename', 'photo_status',
        'gender', 'birth_place', 'birth_date', 'age', 'education',
        'province', 'city', 'district', 'village',
        'phone', 'parent_name', 'parent_phone',
        'is_active', 'program_status', 'is_repeat', 'original_batch',
        'pin_hash', 'created_at', 'updated_at', 'deleted_at'
      ]
    },
    {
      name: 'Daily Attendance',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 1,
      freezeCols: 6,
      hiddenCols: [1, 2], // id, student_id
      headers: [
        'id', 'student_id', 'No', 'Batch', 'Level', 'Student Name', 'Class Name', 'Tutor',
        'D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10',
        'D11', 'D12', 'D13', 'D14', 'D15', 'D16', 'D17', 'D18', 'D19', 'D20',
        'P', 'L', 'E', 'A', 'Rate'
      ]
    },
    {
      name: 'Recap Attendance',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 1,
      freezeCols: 6,
      hiddenCols: [1], // student_id
      headers: [
        'student_id', 'No', 'Batch', 'Level', 'Student Name',
        'Week 1', 'Week 2', 'Week 3', 'Week 4',
        'Vocabulary Rate', 'Storytelling Rate', 'Grammar Rate', 'Speaking Rate',
        isCec ? 'Basic/GFS/Pron Rate' : 'Program Rate',
        'Present', 'Late', 'Excused', 'Absent', 'Overall Rate'
      ]
    }
  ];

  if (!isAlumni) {
    tabs.push({
      name: 'Schedule & Venue',
      color: LIGHT_THEME.PILLAR_A,
      freezeRows: 1,
      freezeCols: 5,
      hiddenCols: [1], // id
      headers: [
        'id', 'No', 'Level', 'Code', 'Class Name', 'Day', 'Start', 'End', 'Duration',
        'Room', 'Tutor', 'Students', 'Rate', 'Status', 'Mode',
        'Passing Score (%)', 'Maximum Points', 'Minimum Points'
      ]
    });
  }

  tabs.push({
    name: 'English Area',
    color: LIGHT_THEME.PILLAR_A,
    freezeRows: 1,
    freezeCols: 6,
    hiddenCols: [1, 2], // id, student_id
    headers: [
      'id', 'student_id', 'No', 'Batch', 'Level', 'Student Name',
      'Date', 'Room', 'Tutor', 'Word Count', 'Fine Amount', 'Paid Amount', 'Debt', 'Payment Method', 'Paid At'
    ]
  });

  if (isCec) {
    tabs.push(
      {
        name: '1st Step Grades',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 1,
        freezeCols: 6,
        hiddenCols: [1], // student_id
        headers: [
          'student_id', 'No', 'Batch', 'Level', 'Student Name',
          'PT Interview', 'PT Vocab', 'PT Grammar',
          'Vocab W1', 'Vocab W2', 'Vocab W3', 'Vocab W4', 'Vocab Exam', 'Vocab Score', 'Vocab Grade',
          'Story EX-1', 'Story EX-2', 'Story EX-3', 'Story EX-4', 'Story Score', 'Story Grade',
          'Grammar EX-1', 'Grammar EX-2', 'Grammar Score', 'Grammar Grade',
          'Speaking EX-1', 'Speaking EX-2', 'Speaking Score', 'Speaking Grade',
          'Basic Score', 'Basic Grade',
          'Step 1 Average', 'Step 1 Grade', 'Status'
        ]
      },
      {
        name: '2nd Step Grades',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 1,
        freezeCols: 6,
        hiddenCols: [1],
        headers: [
          'student_id', 'No', 'Batch', 'Level', 'Student Name',
          'PT Step 2',
          'Vocab W1', 'Vocab W2', 'Vocab W3', 'Vocab W4', 'Vocab Exam', 'Vocab Score', 'Vocab Grade',
          'Story EX-1', 'Story EX-2', 'Story EX-3', 'Story EX-4', 'Story Score', 'Story Grade',
          'Grammar EX-1', 'Grammar EX-2', 'Grammar Score', 'Grammar Grade',
          'Speaking EX-1', 'Speaking EX-2', 'Speaking Score', 'Speaking Grade',
          'GFS EX-1', 'GFS EX-2', 'GFS Score', 'GFS Grade',
          'Step 2 Average', 'Step 2 Grade', 'Status'
        ]
      },
      {
        name: '3rd Step Grades',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 1,
        freezeCols: 6,
        hiddenCols: [1],
        headers: [
          'student_id', 'No', 'Batch', 'Level', 'Student Name',
          'Vocab W1', 'Vocab W2', 'Vocab W3', 'Vocab W4', 'Vocab Exam', 'Vocab Score', 'Vocab Grade',
          'Story EX-1', 'Story EX-2', 'Story EX-3', 'Story EX-4', 'Story Score', 'Story Grade',
          'Grammar EX-1', 'Grammar EX-2', 'Grammar Score', 'Grammar Grade',
          'Speaking EX-1', 'Speaking EX-2', 'Speaking Score', 'Speaking Grade',
          'Pronunciation EX-1', 'Pronunciation EX-2', 'Pronunciation Score', 'Pronunciation Grade',
          'Step 3 Average', 'Step 3 Grade', 'Status'
        ]
      },
      {
        name: 'Final Evaluation',
        color: LIGHT_THEME.PILLAR_C,
        freezeRows: 1,
        freezeCols: 6,
        hiddenCols: [1],
        headers: [
          'student_id', 'No', 'Batch', 'Level', 'Student Name',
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
      freezeRows: 1,
      freezeCols: 6,
      hiddenCols: [1],
      headers: [
        'student_id', 'No', 'Batch', 'Level', 'Student Name', 'Program',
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
    freezeRows: 1,
    freezeCols: 6,
    hiddenCols: [1, 2],
    headers: [
      'id', 'student_id', 'No', 'Batch', 'Level', 'Student Name', 'Week', 'Topic',
      'Words R1', 'Words R2', 'Words R3', 'Words R4', 'Words R5', 'Words R6', 'Words R7', 'Words Passed',
      'Phrases R1', 'Phrases R2', 'Phrases R3', 'Phrases R4', 'Phrases R5', 'Phrases R6', 'Phrases R7', 'Phrases Passed',
      'Weekly Words', 'Weekly Score', 'Weekly Grade'
    ]
  });

  if (!isAlumni) {
    tabs.push(
      {
        name: 'Tutors',
        color: LIGHT_THEME.PILLAR_D,
        freezeRows: 1,
        freezeCols: 4,
        hiddenCols: [1],
        headers: ['id', 'No', 'Photo', 'Full Name', 'Gender', 'Specialty', 'Status', 'Photo URL']
      },
      {
        name: 'Audit',
        color: LIGHT_THEME.PILLAR_D,
        freezeRows: 1,
        freezeCols: 0,
        hiddenCols: [],
        headers: ['Timestamp', 'Actor', 'Action', 'Tab Target', 'Summary']
      }
    );
  }

  return tabs;
}

/**
 * 1-Click Idempotent Setup: Membuat folder Drive & 4 file Google Sheets dengan aman.
 */
function setupTopsCoreDrive() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOPSCORE_API_SECRET')) {
    props.setProperty('TOPSCORE_API_SECRET', Utilities.getUuid().replace(/-/g, ''));
  }

  const rootFolder = getOrCreateFolder_(DriveApp.getRootFolder(), TOPSCORE_FOLDER_NAME);
  const photosRoot = getOrCreateFolder_(rootFolder, PHOTOS_FOLDER_NAME);
  const cecPhotos = getOrCreateFolder_(photosRoot, 'CEC');
  const topPhotos = getOrCreateFolder_(photosRoot, 'TOP');

  props.setProperty('FOLDER_ROOT_ID', rootFolder.getId());
  props.setProperty('FOLDER_PHOTOS_CEC_ID', cecPhotos.getId());
  props.setProperty('FOLDER_PHOTOS_TOP_ID', topPhotos.getId());

  const specs = [
    { key: 'CEC_ACTIVE', name: FILE_NAMES.CEC_ACTIVE, isCec: true, isAlumni: false },
    { key: 'CEC_ALUMNI', name: FILE_NAMES.CEC_ALUMNI, isCec: true, isAlumni: true },
    { key: 'TOP_ACTIVE', name: FILE_NAMES.TOP_ACTIVE, isCec: false, isAlumni: false },
    { key: 'TOP_ALUMNI', name: FILE_NAMES.TOP_ALUMNI, isCec: false, isAlumni: true }
  ];

  const createdIds = {};
  specs.forEach(spec => {
    const ss = getOrCreateSpreadsheet_(rootFolder, spec.name);
    props.setProperty('SS_' + spec.key + '_ID', ss.getId());
    createdIds[spec.key] = ss.getId();
    configureSpreadsheetTabs_(ss, getTabDefinitions(spec.isCec, spec.isAlumni));
  });

  Logger.log('Setup selesai! File IDs: ' + JSON.stringify(createdIds));
  Logger.log('API Secret (simpan di .env / Admin): ' + props.getProperty('TOPSCORE_API_SECRET'));
  return createdIds;
}

function getOrCreateFolder_(parent, name) {
  const iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

function getOrCreateSpreadsheet_(folder, name) {
  const iter = folder.getFilesByName(name);
  if (iter.hasNext()) {
    return SpreadsheetApp.openById(iter.next().getId());
  }
  const rootIter = DriveApp.getFilesByName(name);
  if (rootIter.hasNext()) {
    const existingFile = rootIter.next();
    existingFile.moveTo(folder);
    return SpreadsheetApp.openById(existingFile.getId());
  }
  const ss = SpreadsheetApp.create(name);
  const file = DriveApp.getFileById(ss.getId());
  file.moveTo(folder);
  return ss;
}

function configureSpreadsheetTabs_(ss, tabDefs) {
  const existingDefault = ss.getSheetByName('Sheet1');
  tabDefs.forEach((def, idx) => {
    let sheet = ss.getSheetByName(def.name);
    if (!sheet) {
      sheet = ss.insertSheet(def.name, idx);
    }
    sheet.setTabColor(def.color);

    // Header baris 1 hanya ditulis jika baris 1 masih kosong
    const lastCol = def.headers.length;
    const headerRange = sheet.getRange(1, 1, 1, lastCol);
    const existingVals = headerRange.getValues()[0];
    if (existingVals.every(v => v === '' || v === null)) {
      headerRange.setValues([def.headers]);
    }

    headerRange
      .setBackground(LIGHT_THEME.HEADER_BG)
      .setFontColor(LIGHT_THEME.HEADER_TEXT)
      .setFontWeight('bold')
      .setHorizontalAlignment('center')
      .setVerticalAlignment('middle');
    sheet.setRowHeight(1, 30);

    if (def.freezeRows > 0) sheet.setFrozenRows(def.freezeRows);
    if (def.freezeCols > 0) sheet.setFrozenColumns(def.freezeCols);

    (def.hiddenCols || []).forEach(colIdx => {
      if (colIdx <= sheet.getMaxColumns()) {
        sheet.hideColumns(colIdx);
      }
    });
  });

  if (existingDefault && ss.getSheets().length > 1) {
    ss.deleteSheet(existingDefault);
  }
}

/**
 * Web App Endpoints (GET & POST)
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  if (!isAuthorized_(params.secret)) {
    return jsonResponse_({ ok: false, error: 'Unauthorized' });
  }
  const action = params.action || 'ping';
  if (action === 'ping') {
    return jsonResponse_({ ok: true, service: 'TopsCore Google Sheets Bridge', timestamp: new Date().toISOString() });
  }
  if (action === 'getIds') {
    const props = PropertiesService.getScriptProperties();
    return jsonResponse_({
      ok: true,
      ids: {
        CEC_ACTIVE: props.getProperty('SS_CEC_ACTIVE_ID') || '',
        CEC_ALUMNI: props.getProperty('SS_CEC_ALUMNI_ID') || '',
        TOP_ACTIVE: props.getProperty('SS_TOP_ACTIVE_ID') || '',
        TOP_ALUMNI: props.getProperty('SS_TOP_ALUMNI_ID') || ''
      }
    });
  }
  if (action === 'readTab') {
    const ss = getSpreadsheetByKey_(params.target || 'CEC_ACTIVE');
    const sheet = ss.getSheetByName(params.tab);
    if (!sheet) return jsonResponse_({ ok: false, error: 'Tab not found: ' + params.tab });
    return jsonResponse_({ ok: true, rows: readSheetObjects_(sheet) });
  }
  return jsonResponse_({ ok: false, error: 'Unknown action' });
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Invalid JSON payload' });
  }
  if (!isAuthorized_(body.secret)) {
    return jsonResponse_({ ok: false, error: 'Unauthorized' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    switch (body.action) {
      case 'upsertStudents':
        return jsonResponse_(handleUpsertStudents_(body.institution, body.rows || [], body.targetKey, Boolean(body.replace)));
      case 'upsertTutors':
        return jsonResponse_(handleUpsertTutors_(body.rows || []));
      case 'uploadPhoto':
        return jsonResponse_(handleUploadPhoto_(body));
      case 'syncThemeColors':
        return jsonResponse_(handleSyncThemeColors_(body.theme || {}));
      case 'upsertAttendance':
        return jsonResponse_(handleUpsertAttendance_(body));
      case 'upsertSchedule':
        return jsonResponse_(handleUpsertSchedule_(body.institution, body.rows || []));
      case 'archiveAlumni':
        return jsonResponse_(handleArchiveAlumni_(body.institution, body.studentIds || []));
      case 'upsertGrades':
        return jsonResponse_(handleUpsertGrades_(body));
      case 'upsertFinalEvaluation':
        return jsonResponse_(handleUpsertFinalEvaluation_(body));
      case 'upsertVocab':
        return jsonResponse_(handleUpsertVocab_(body));
      default:
        return jsonResponse_({ ok: false, error: 'Unknown action: ' + body.action });
    }
  } finally {
    lock.releaseLock();
  }
}

function isAuthorized_(secret) {
  const expected = PropertiesService.getScriptProperties().getProperty('TOPSCORE_API_SECRET');
  return Boolean(expected && secret && secret === expected);
}

function getSpreadsheetByKey_(key) {
  const id = PropertiesService.getScriptProperties().getProperty('SS_' + key + '_ID');
  if (!id) throw new Error('Spreadsheet ID not configured for ' + key + '. Run setupTopsCoreDrive() first.');
  return SpreadsheetApp.openById(id);
}

function readSheetObjects_(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  return values.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

function formatStudentsSheet_(sheet, headers, rowCount) {
  const hiddenCols = [1, 3, 6, 11, 12, 13, 26, 28, 29, 30, 31, 32, 33];
  hiddenCols.forEach(c => {
    if (c <= sheet.getMaxColumns()) sheet.hideColumns(c);
  });
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(9);
  if (rowCount > 0) {
    sheet.setRowHeights(2, rowCount, 32);
    const dataRange = sheet.getRange(2, 1, rowCount, headers.length);
    dataRange
      .setVerticalAlignment('middle')
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
      .setFontSize(10);
    // Clean alternating row backgrounds
    const bgs = [];
    for (let i = 0; i < rowCount; i++) {
      const bg = i % 2 === 0 ? LIGHT_THEME.ROW_EVEN : LIGHT_THEME.ROW_ODD;
      bgs.push(new Array(headers.length).fill(bg));
    }
    dataRange.setBackgrounds(bgs);
  }
}

function handleUpsertStudents_(institution, rows, targetKey, replace) {
  const inst = String(institution || 'CEC').toUpperCase();
  const key = targetKey || (inst === 'TOP' ? 'TOP_ACTIVE' : 'CEC_ACTIVE');
  const ss = getSpreadsheetByKey_(key);
  const sheet = ss.getSheetByName('Students');
  const data = sheet.getDataRange().getValues();
  const headers = data[0];

  const buildRow = (item, rowNum) => headers.map(h => {
    if (h === 'photo_preview') {
      return `=IF(K${rowNum}="","",IFERROR(IMAGE(K${rowNum}),HYPERLINK(K${rowNum},"View Photo")))`;
    }
    if (h === 'age') {
      return `=IF(P${rowNum}="","",DATEDIF(P${rowNum},TODAY(),"Y"))`;
    }
    return item[h] !== undefined && item[h] !== null ? item[h] : '';
  });

  if (replace) {
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
    }
    if (rows.length > 0) {
      const matrix = rows.map((item, idx) => buildRow(item, idx + 2));
      sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
    }
    formatStudentsSheet_(sheet, headers, rows.length);
    return { ok: true, target: key, replaced: rows.length };
  }

  const idCol = headers.indexOf('id');
  const existingRowMap = {};
  for (let r = 1; r < data.length; r++) {
    const idVal = String(data[r][idCol] || '').trim();
    if (idVal) existingRowMap[idVal] = r + 1;
  }

  let inserted = 0;
  let updated = 0;
  rows.forEach(item => {
    const targetRow = existingRowMap[String(item.id)];
    const rowNum = targetRow || (sheet.getLastRow() + 1);
    const rowArr = buildRow(item, rowNum);
    if (targetRow) {
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([rowArr]);
      updated++;
    } else {
      sheet.appendRow(rowArr);
      existingRowMap[String(item.id)] = sheet.getLastRow();
      inserted++;
    }
  });
  formatStudentsSheet_(sheet, headers, Math.max(0, sheet.getLastRow() - 1));
  return { ok: true, target: key, inserted, updated };
}

function handleUpsertTutors_(rows) {
  const targets = ['CEC_ACTIVE', 'TOP_ACTIVE'];
  const summary = {};
  targets.forEach(key => {
    const ss = getSpreadsheetByKey_(key);
    const sheet = ss.getSheetByName('Tutors');
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const idCol = headers.indexOf('id');
    const map = {};
    for (let r = 1; r < data.length; r++) {
      const idVal = String(data[r][idCol] || '').trim();
      if (idVal) map[idVal] = r + 1;
    }
    let count = 0;
    rows.forEach((t, idx) => {
      const rowNum = map[String(t.id)] || (sheet.getLastRow() + 1);
      const rowArr = [
        t.id || '',
        idx + 1,
        `=IF(H${rowNum}="","",IMAGE(H${rowNum}))`,
        t.full_name || '',
        t.gender || '',
        t.specialty || '',
        t.is_active === false ? 'INACTIVE' : 'ACTIVE',
        t.photo_url || ''
      ];
      if (map[String(t.id)]) {
        sheet.getRange(map[String(t.id)], 1, 1, headers.length).setValues([rowArr]);
      } else {
        sheet.appendRow(rowArr);
      }
      count++;
    });
    summary[key] = count;
  });
  return { ok: true, synced: summary };
}

function handleUploadPhoto_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const props = PropertiesService.getScriptProperties();
  const folderId = props.getProperty(inst === 'CEC' ? 'FOLDER_PHOTOS_CEC_ID' : 'FOLDER_PHOTOS_TOP_ID');
  const folder = DriveApp.getFolderById(folderId);

  const clean = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();
  const baseName = `${clean(inst)} ${clean(body.program)} ${clean(body.batch)} - ${clean(body.studentName)}`;
  const fileName = `${baseName}.jpg`;

  // Reuse existing photo in Drive to prevent duplicate "(2).jpg" files;
  // if overwrite=true (student/admin photo change), trash old file(s) first so only 1 copy remains.
  const existingFiles = folder.getFilesByName(fileName);
  if (existingFiles.hasNext()) {
    if (!body.overwrite) {
      const existing = existingFiles.next();
      return {
        ok: true,
        fileId: existing.getId(),
        fileName: existing.getName(),
        photoUrl: 'https://lh3.googleusercontent.com/d/' + existing.getId(),
        skipped: true
      };
    }
    while (existingFiles.hasNext()) {
      existingFiles.next().setTrashed(true);
    }
  }

  const rawB64 = String(body.base64 || '').replace(/^data:image\/\w+;base64,/, '');
  const blob = Utilities.newBlob(Utilities.base64Decode(rawB64), body.mimeType || 'image/jpeg', fileName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const photoUrl = 'https://lh3.googleusercontent.com/d/' + file.getId();
  return { ok: true, fileId: file.getId(), fileName: fileName, photoUrl: photoUrl };
}

function handleSyncThemeColors_(theme) {
  const headerBg = theme.headerBg || LIGHT_THEME.HEADER_BG;
  const headerText = theme.headerText || LIGHT_THEME.HEADER_TEXT;
  ['CEC_ACTIVE', 'CEC_ALUMNI', 'TOP_ACTIVE', 'TOP_ALUMNI'].forEach(key => {
    const ss = getSpreadsheetByKey_(key);
    ss.getSheets().forEach(sheet => {
      const lastCol = Math.max(1, sheet.getLastColumn());
      sheet.getRange(1, 1, 1, lastCol).setBackground(headerBg).setFontColor(headerText);
    });
  });
  return { ok: true, applied: { headerBg, headerText } };
}

/**
 * Phase 2: Upsert Daily Attendance (1 row = 1 student per class)
 * body: { institution, className, tutorName, meetingNumber (1..20), rows: [{ student_id, batch, level, name, status }] }
 */
function handleUpsertAttendance_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const ss = getSpreadsheetByKey_(inst === 'TOP' ? 'TOP_ACTIVE' : 'CEC_ACTIVE');
  const sheet = ss.getSheetByName('Daily Attendance');
  if (!sheet) throw new Error('Daily Attendance tab not found');

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  const meetingNum = Math.max(1, Math.min(20, Number(body.meetingNumber || 1)));
  const dayHeader = 'D' + (meetingNum < 10 ? '0' + meetingNum : String(meetingNum));
  const dayColIdx = headers.indexOf(dayHeader);
  if (dayColIdx < 0) throw new Error('Day column not found: ' + dayHeader);

  const rowMap = {};
  for (let r = 1; r < data.length; r++) {
    const k = String(data[r][idCol] || '').trim();
    if (k) rowMap[k] = r + 1;
  }

  const statusCode = (st) => {
    const s = String(st || '').toUpperCase();
    if (s === 'PRESENT' || s === 'P') return 'P';
    if (s === 'LATE' || s === 'L') return 'L';
    if (s === 'EXCUSED' || s === 'SICK' || s === 'E') return 'E';
    if (s === 'ABSENT' || s === 'A') return 'A';
    return '';
  };

  let updated = 0;
  let inserted = 0;
  const className = String(body.className || '').trim();
  const tutorName = String(body.tutorName || '').trim();

  (body.rows || []).forEach((item, idx) => {
    const sid = String(item.student_id || '').trim();
    if (!sid) return;
    const compositeId = sid + '::' + className;
    const code = statusCode(item.status);
    let targetRow = rowMap[compositeId];

    if (targetRow) {
      sheet.getRange(targetRow, dayColIdx + 1).setValue(code);
      if (tutorName) sheet.getRange(targetRow, headers.indexOf('Tutor') + 1).setValue(tutorName);
      updated++;
    } else {
      const nextRow = sheet.getLastRow() + 1;
      const newRow = headers.map(h => {
        if (h === 'id') return compositeId;
        if (h === 'student_id') return sid;
        if (h === 'No') return nextRow - 1;
        if (h === 'Batch') return item.batch || '';
        if (h === 'Level') return item.level ?? '';
        if (h === 'Student Name') return item.name || '';
        if (h === 'Class Name') return className;
        if (h === 'Tutor') return tutorName;
        if (h === dayHeader) return code;
        if (h === 'P') return `=COUNTIF(I${nextRow}:AB${nextRow},"P")`;
        if (h === 'L') return `=COUNTIF(I${nextRow}:AB${nextRow},"L")`;
        if (h === 'E') return `=COUNTIF(I${nextRow}:AB${nextRow},"E")`;
        if (h === 'A') return `=COUNTIF(I${nextRow}:AB${nextRow},"A")`;
        if (h === 'Rate') return `=IF((AC${nextRow}+AD${nextRow}+AE${nextRow}+AF${nextRow})=0,0,ROUND((AC${nextRow}+AD${nextRow})/(AC${nextRow}+AD${nextRow}+AE${nextRow}+AF${nextRow})*100,1))`;
        return '';
      });
      sheet.appendRow(newRow);
      rowMap[compositeId] = sheet.getLastRow();
      inserted++;
    }
  });

  return { ok: true, institution: inst, day: dayHeader, inserted, updated };
}

/**
 * Phase 2: Upsert Schedule & Venue rows
 */
function handleUpsertSchedule_(institution, rows) {
  const inst = String(institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const ss = getSpreadsheetByKey_(inst === 'TOP' ? 'TOP_ACTIVE' : 'CEC_ACTIVE');
  const sheet = ss.getSheetByName('Schedule & Venue');
  if (!sheet) throw new Error('Schedule & Venue tab not found');

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  const rowMap = {};
  for (let r = 1; r < data.length; r++) {
    const k = String(data[r][idCol] || '').trim();
    if (k) rowMap[k] = r + 1;
  }

  let inserted = 0;
  let updated = 0;
  rows.forEach((item, idx) => {
    const rowId = String(item.id || item.code || '');
    if (!rowId) return;
    const rowArr = headers.map(h => {
      if (h === 'id') return rowId;
      if (h === 'No') return item.no || (idx + 1);
      if (h === 'Level') return item.level ?? '';
      if (h === 'Code') return item.code || '';
      if (h === 'Class Name') return item.class_name || item.name || '';
      if (h === 'Day') return item.day || '';
      if (h === 'Start') return item.start_time || '';
      if (h === 'End') return item.end_time || '';
      if (h === 'Duration') return item.duration || '';
      if (h === 'Room') return item.room || '';
      if (h === 'Tutor') return item.tutor || '';
      if (h === 'Students') return item.students ?? 0;
      if (h === 'Rate') return item.rate ?? '';
      if (h === 'Status') return item.status || 'ACTIVE';
      if (h === 'Mode') return item.mode || '';
      if (h === 'Passing Score (%)') return item.passing_score ?? 60;
      if (h === 'Maximum Points') return item.max_points ?? '';
      if (h === 'Minimum Points') return item.min_points ?? '';
      return '';
    });

    if (rowMap[rowId]) {
      sheet.getRange(rowMap[rowId], 1, 1, headers.length).setValues([rowArr]);
      updated++;
    } else {
      sheet.appendRow(rowArr);
      rowMap[rowId] = sheet.getLastRow();
      inserted++;
    }
  });

  return { ok: true, institution: inst, inserted, updated };
}

/**
 * Phase 2: Move graduated/archived students from Active sheet to Alumni sheet
 */
function handleArchiveAlumni_(institution, studentIds) {
  const inst = String(institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const activeSs = getSpreadsheetByKey_(inst === 'TOP' ? 'TOP_ACTIVE' : 'CEC_ACTIVE');
  const alumniSs = getSpreadsheetByKey_(inst === 'TOP' ? 'TOP_ALUMNI' : 'CEC_ALUMNI');
  const activeSheet = activeSs.getSheetByName('Students');
  const alumniSheet = alumniSs.getSheetByName('Students');
  if (!activeSheet || !alumniSheet) throw new Error('Students tab missing');

  const idSet = {};
  (studentIds || []).forEach(id => { idSet[String(id)] = true; });
  const data = activeSheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  const statusCol = headers.indexOf('program_status');
  const activeCol = headers.indexOf('is_active');

  const alumniData = alumniSheet.getDataRange().getValues();
  const alumniIds = {};
  for (let r = 1; r < alumniData.length; r++) {
    const aid = String(alumniData[r][0] || '').trim();
    if (aid) alumniIds[aid] = r + 1;
  }

  let moved = 0;
  const rowsToDelete = [];
  for (let r = 1; r < data.length; r++) {
    const sid = String(data[r][idCol] || '').trim();
    if (!idSet[sid]) continue;
    const rowCopy = data[r].slice();
    if (statusCol >= 0) rowCopy[statusCol] = 'GRADUATED';
    if (activeCol >= 0) rowCopy[activeCol] = false;

    if (alumniIds[sid]) {
      alumniSheet.getRange(alumniIds[sid], 1, 1, headers.length).setValues([rowCopy]);
    } else {
      alumniSheet.appendRow(rowCopy);
    }
    rowsToDelete.push(r + 1);
    moved++;
  }

  // Delete bottom-up so row indices stay valid
  rowsToDelete.sort((a, b) => b - a).forEach(r => activeSheet.deleteRow(r));
  return { ok: true, institution: inst, moved };
}

/**
 * Phase 3: Upsert Step Grades (CEC: 1st/2nd/3rd Step Grades, TOP: Grades)
 */
function handleUpsertGrades_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const ss = getSpreadsheetByKey_(inst === 'TOP' ? 'TOP_ACTIVE' : 'CEC_ACTIVE');
  const step = Number(body.stepLevel || 1);
  const tabName = inst === 'TOP'
    ? 'Grades'
    : (step === 2 ? '2nd Step Grades' : (step === 3 ? '3rd Step Grades' : '1st Step Grades'));
  const sheet = ss.getSheetByName(tabName);
  if (!sheet) throw new Error('Grades tab not found: ' + tabName);

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('student_id');
  const rowMap = {};
  for (let r = 1; r < data.length; r++) {
    const k = String(data[r][idCol] || '').trim();
    if (k) rowMap[k] = r + 1;
  }

  let inserted = 0;
  let updated = 0;
  (body.rows || []).forEach(item => {
    const sid = String(item.student_id || '').trim();
    if (!sid) return;
    const fields = item.fields || {};
    let targetRow = rowMap[sid];

    if (targetRow) {
      const existing = data[targetRow - 1] ? data[targetRow - 1].slice() : new Array(headers.length).fill('');
      headers.forEach((h, i) => {
        if (fields[h] !== undefined) existing[i] = fields[h];
        if (inst === 'TOP' && h === 'Certificate No' && !existing[i]) {
          existing[i] = `=IF(INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))="","","TOP/M/"&UPPER(LEFT(F${targetRow},3))&"."&INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
        }
      });
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([existing]);
      updated++;
    } else {
      const nextRow = sheet.getLastRow() + 1;
      const newRow = headers.map(h => {
        if (h === 'student_id') return sid;
        if (h === 'No') return nextRow - 1;
        if (h === 'Batch') return item.batch || '';
        if (h === 'Level') return item.level ?? '';
        if (h === 'Student Name') return item.name || '';
        if (h === 'Program') return item.program || '';
        if (inst === 'TOP' && h === 'Certificate No') {
          return `=IF(INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))="","","TOP/M/"&UPPER(LEFT(F${nextRow},3))&"."&INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
        }
        return fields[h] !== undefined ? fields[h] : '';
      });
      sheet.appendRow(newRow);
      rowMap[sid] = sheet.getLastRow();
      inserted++;
    }
  });

  return { ok: true, institution: inst, tab: tabName, inserted, updated };
}

/**
 * Phase 3: Upsert Final Evaluation + Roman-numeral Certificate No formula (CEC)
 */
function handleUpsertFinalEvaluation_(body) {
  const ss = getSpreadsheetByKey_('CEC_ACTIVE');
  const sheet = ss.getSheetByName('Final Evaluation');
  if (!sheet) throw new Error('Final Evaluation tab not found');

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('student_id');
  const rowMap = {};
  for (let r = 1; r < data.length; r++) {
    const k = String(data[r][idCol] || '').trim();
    if (k) rowMap[k] = r + 1;
  }

  let inserted = 0;
  let updated = 0;
  (body.rows || []).forEach(item => {
    const sid = String(item.student_id || '').trim();
    if (!sid) return;
    const fields = item.fields || {};
    let targetRow = rowMap[sid];

    if (targetRow) {
      const existing = data[targetRow - 1] ? data[targetRow - 1].slice() : new Array(headers.length).fill('');
      headers.forEach((h, i) => {
        if (fields[h] !== undefined) existing[i] = fields[h];
        if (h === 'Certificate No' && !existing[i]) {
          existing[i] = `=IF(INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))="","","CEC/M/C."&INDEX(Students!B:B,MATCH(A${targetRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
        }
      });
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([existing]);
      updated++;
    } else {
      const nextRow = sheet.getLastRow() + 1;
      const newRow = headers.map(h => {
        if (h === 'student_id') return sid;
        if (h === 'No') return nextRow - 1;
        if (h === 'Batch') return item.batch || '';
        if (h === 'Level') return item.level ?? '';
        if (h === 'Student Name') return item.name || '';
        if (h === 'Certificate No') {
          return `=IF(INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))="","","CEC/M/C."&INDEX(Students!B:B,MATCH(A${nextRow},Students!A:A,0))&"/"&ROMAN(MONTH(TODAY()))&"/"&YEAR(TODAY()))`;
        }
        return fields[h] !== undefined ? fields[h] : '';
      });
      sheet.appendRow(newRow);
      rowMap[sid] = sheet.getLastRow();
      inserted++;
    }
  });

  return { ok: true, tab: 'Final Evaluation', inserted, updated };
}

/**
 * Phase 3: Upsert Vocab Daily & Weekly (7x7 repetitions >= 70% mastery)
 */
function handleUpsertVocab_(body) {
  const inst = String(body.institution || 'CEC').toUpperCase() === 'TOP' ? 'TOP' : 'CEC';
  const ss = getSpreadsheetByKey_(inst === 'TOP' ? 'TOP_ACTIVE' : 'CEC_ACTIVE');
  const sheet = ss.getSheetByName('Vocab Daily & Weekly');
  if (!sheet) throw new Error('Vocab Daily & Weekly tab not found');

  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  const rowMap = {};
  for (let r = 1; r < data.length; r++) {
    const k = String(data[r][idCol] || '').trim();
    if (k) rowMap[k] = r + 1;
  }

  let inserted = 0;
  let updated = 0;
  (body.rows || []).forEach(item => {
    const sid = String(item.student_id || '').trim();
    const rowId = String(item.id || `${sid}::W${item.week || 1}::${item.topic || ''}`);
    if (!rowId) return;
    const fields = item.fields || {};
    let targetRow = rowMap[rowId];

    if (targetRow) {
      const existing = data[targetRow - 1] ? data[targetRow - 1].slice() : new Array(headers.length).fill('');
      headers.forEach((h, i) => {
        if (fields[h] !== undefined) existing[i] = fields[h];
      });
      sheet.getRange(targetRow, 1, 1, headers.length).setValues([existing]);
      updated++;
    } else {
      const nextRow = sheet.getLastRow() + 1;
      const newRow = headers.map(h => {
        if (h === 'id') return rowId;
        if (h === 'student_id') return sid;
        if (h === 'No') return nextRow - 1;
        if (h === 'Batch') return item.batch || '';
        if (h === 'Level') return item.level ?? '';
        if (h === 'Student Name') return item.name || '';
        if (h === 'Week') return item.week || '';
        if (h === 'Topic') return item.topic || '';
        if (h === 'Words Passed') return `=COUNTIF(I${nextRow}:O${nextRow},">=70")`;
        if (h === 'Phrases Passed') return `=COUNTIF(Q${nextRow}:W${nextRow},">=70")`;
        return fields[h] !== undefined ? fields[h] : '';
      });
      sheet.appendRow(newRow);
      rowMap[rowId] = sheet.getLastRow();
      inserted++;
    }
  });

  return { ok: true, institution: inst, tab: 'Vocab Daily & Weekly', inserted, updated };
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
