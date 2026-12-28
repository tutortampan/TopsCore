/**
 * TopsCore SSOT — Indonesia Education & Major Registry (js/indonesia-education.js)
 * Curated searchable dataset of universities, vocational/high schools (focus: NTB / Mataram / Lombok + major national),
 * and their standard majors/jurusan for autocomplete pickers (zero free-text typos).
 */

export const DEGREE_LEVELS = [
  { value: 'kindergarten', label: 'Kindergarten' },
  { value: 'elementary', label: 'Elementary School' },
  { value: 'junior_high', label: 'Junior High School' },
  { value: 'senior_high', label: 'Senior High School' },
  { value: 'vocational_high', label: 'Vocational High School' },
  { value: 'diploma', label: 'Diploma Degree' },
  { value: 'bachelor', label: "Bachelor's Degree" },
  { value: 'master', label: "Master's Degree" },
  { value: 'doctorate', label: 'Doctorate Degree' }
];

const SMA_MAJORS = ['IPA (Science)', 'IPS (Social Studies)', 'Bahasa (Language)', 'Kurikulum Merdeka'];
const MA_MAJORS = ['IPA (Science)', 'IPS (Social Studies)', 'Bahasa (Language)', 'Agama (Religious Studies)'];
const SMK_TOURISM_MAJORS = ['Perhotelan (Hospitality)', 'Usaha Layanan Wisata (Tour & Travel)', 'Tata Boga (Culinary)', 'Tata Busana', 'DKV / Multimedia', 'TKJ (TJKT)'];
const SMK_TECH_MAJORS = ['TKJ / TJKT (Computer & Network)', 'RPL / PPLG (Software Engineering)', 'DKV / Multimedia', 'Teknik Kendaraan Ringan (Automotive)', 'Teknik Sepeda Motor', 'Teknik Elektronika', 'Teknik Listrik', 'Akuntansi & Keuangan', 'Manajemen Perkantoran'];
const UNI_GENERAL_MAJORS = [
  'Pendidikan Bahasa Inggris', 'Sastra Inggris', 'Ilmu Hukum', 'Manajemen', 'Akuntansi',
  'Ekonomi Pembangunan', 'Ilmu Komunikasi', 'Administrasi Publik', 'Psikologi',
  'Teknik Informatika', 'Sistem Informasi', 'Teknik Sipil', 'Teknik Elektro', 'Teknik Mesin',
  'Kedokteran', 'Farmasi', 'Keperawatan', 'Kesehatan Masyarakat', 'Gizi',
  'Pertanian / Agroteknologi', 'Peternakan', 'Biologi', 'Matematika', 'Fisika', 'Kimia',
  'Pendidikan Bahasa Indonesia', 'Pendidikan Matematika', 'Pendidikan Biologi', 'PGSD',
  'Pariwisata', 'Perhotelan'
];

export const EDUCATION_INSTITUTIONS = [
  // ── NTB / Mataram / Lombok Universities & Colleges ──
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Pendidikan Mandalika Mataram',
    aliases: ['undikma', 'ikip mataram', 'mandalika', 'mataram', 's1', 'bachelor'],
    majors: [
      'Pendidikan Bahasa Inggris', 'Pendidikan Bahasa Indonesia', 'Pendidikan Matematika',
      'Pendidikan Biologi', 'Pendidikan Fisika', 'Pendidikan Kimia', 'Pendidikan Olahraga',
      'Bimbingan dan Konseling', 'Administrasi Pendidikan', 'Teknologi Pendidikan',
      'Kedokteran Hewan', 'Kesehatan Masyarakat', 'Ilmu Hukum', 'Manajemen', 'Teknik Sipil',
      'Teknik Informatika', 'Arsitektur', 'Ilmu Komunikasi'
    ]
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Terbuka Mataram',
    aliases: ['ut', 'ut mataram', 'universitas terbuka', 'mataram', 's1', 'bachelor'],
    majors: [
      'Sastra Inggris', 'Pendidikan Bahasa Inggris', 'Ilmu Hukum', 'Manajemen', 'Akuntansi',
      'Ekonomi Pembangunan', 'Ilmu Komunikasi', 'Administrasi Negara', 'Ilmu Pemerintahan',
      'Pendidikan Guru Sekolah Dasar (PGSD)', 'Pendidikan Guru PAUD', 'Sistem Informasi',
      'Statistika', 'Matematika', 'Biologi', 'Agribisnis', 'Perencanaan Wilayah & Kota', 'Pariwisata'
    ]
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Mataram',
    aliases: ['unram', 'mataram', 'ntb', 's1', 'bachelor', 'universitas mataram'],
    majors: [
      'Pendidikan Bahasa Inggris', 'Ilmu Hukum', 'Manajemen', 'Akuntansi', 'Ekonomi Pembangunan',
      'Kedokteran', 'Farmasi', 'Ilmu Komunikasi', 'Sosiologi', 'Hubungan Internasional',
      'Teknik Sipil', 'Teknik Elektro', 'Teknik Mesin', 'Teknik Informatika', 'Arsitektur',
      'Agroteknologi', 'Agribisnis', 'Peternakan', 'Biologi', 'Matematika', 'Fisika', 'Kimia',
      'Ilmu Kelautan', 'Budidaya Perairan', 'Pendidikan Bahasa Indonesia', 'PGSD', 'Pendidikan Matematika'
    ]
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Islam Negeri Mataram',
    aliases: ['uin', 'uin mataram', 'iain mataram', 'mataram', 's1', 'bachelor'],
    majors: [
      'Tadris Bahasa Inggris', 'Pendidikan Agama Islam', 'Tadris Matematika', 'Tadris IPA',
      'Pendidikan Guru Madrasah Ibtidaiyah', 'Hukum Keluarga Islam', 'Hukum Ekonomi Syariah',
      'Ekonomi Syariah', 'Perbankan Syariah', 'Pariwisata Syariah', 'Komunikasi Penyiaran Islam',
      'Bimbingan Konseling Islam', 'Psikologi Islam', 'Teknologi Informasi', 'Kimia'
    ]
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Muhammadiyah Mataram',
    aliases: ['ummat', 'muhammadiyah mataram', 'mataram', 's1', 'bachelor'],
    majors: [
      'Pendidikan Bahasa Inggris', 'Ilmu Hukum', 'Administrasi Publik', 'Ilmu Pemerintahan',
      'Teknik Sipil', 'Teknik Pertambangan', 'Teknologi Hasil Pertanian', 'Perencanaan Wilayah & Kota',
      'Farmasi', 'Kebidanan', 'Pendidikan Matematika', 'Pendidikan Geografi', 'PGSD', 'Bisnis Digital'
    ]
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Bumigora Mataram',
    aliases: ['ubg', 'bumigora', 'mataram', 's1', 'bachelor'],
    majors: [
      'Sastra Inggris', 'Ilmu Komputer', 'Teknik Informatika', 'Teknologi Informasi',
      'Rekayasa Perangkat Lunak', 'Desain Komunikasi Visual', 'Ilmu Komunikasi',
      'Manajemen', 'Akuntansi', 'Pariwisata', 'Gizi', 'Farmasi', 'Hukum'
    ]
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Islam Al-Azhar Mataram',
    aliases: ['unizar', 'al-azhar mataram', 'mataram', 's1', 'bachelor'],
    majors: ['Kedokteran', 'Ilmu Hukum', 'Manajemen', 'Ekonomi Pembangunan', 'Teknik Sipil', 'Agroteknologi', 'Biologi']
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Nahdlatul Wathan Mataram',
    aliases: ['unw', 'unw mataram', 'nahdlatul wathan', 'mataram', 's1', 'bachelor'],
    majors: ['Pendidikan Bahasa Inggris', 'Sastra Inggris', 'Pendidikan Matematika', 'Ilmu Hukum', 'Manajemen', 'Keperawatan', 'Kebidanan', 'Farmasi']
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Teknologi Mataram',
    aliases: ['utm', 'stmik mataram', 'teknologi mataram', 'mataram', 's1', 'bachelor'],
    majors: ['Teknik Informatika', 'Sistem Informasi', 'Teknologi Informasi', 'Bisnis Digital', 'Manajemen', 'Komunikasi', 'Desain Produk']
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Hamzanwadi Selong',
    aliases: ['hamzanwadi', 'selong', 'lombok timur', 's1', 'bachelor'],
    majors: ['Pendidikan Bahasa Inggris', 'Pendidikan Bahasa Indonesia', 'Pendidikan Matematika', 'PGSD', 'Teknik Informatika', 'Sistem Informasi', 'Farmasi', 'Pariwisata']
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas Mahasaraswati Mataram',
    aliases: ['unmas mataram', 'mahasaraswati', 'mataram', 's1', 'bachelor'],
    majors: ['Teknik Sipil', 'Arsitektur', 'Teknik Lingkungan', 'Manajemen', 'Akuntansi', 'Ilmu Hukum']
  },
  {
    degree: "Bachelor's Degree",
    institution: 'Universitas 45 Mataram',
    aliases: ['un45', '45 mataram', 'mataram', 's1', 'bachelor'],
    majors: ['Ilmu Hukum', 'Ilmu Pemerintahan', 'Ilmu Komunikasi', 'Manajemen', 'Teknik Informatika', 'Perikanan']
  },
  {
    degree: 'Diploma Degree',
    institution: 'Politeknik Pariwisata Lombok',
    aliases: ['poltekpar', 'poltekpar lombok', 'praya', 'lombok tengah', 'd3', 'd4', 'diploma', 'pariwisata'],
    majors: ['Divisi Kamar', 'Tata Hidang', 'Seni Kuliner', 'Usaha Perjalanan Wisata', 'Pengelolaan Perhotelan', 'Destinasi Pariwisata']
  },
  {
    degree: 'Diploma Degree',
    institution: 'Poltekkes Kemenkes Mataram',
    aliases: ['poltekkes', 'poltekkes mataram', 'd3', 'd4', 'diploma', 'kesehatan'],
    majors: ['Keperawatan', 'Kebidanan', 'Gizi', 'Teknologi Laboratorium Medis']
  },
  {
    degree: "Bachelor's Degree",
    institution: 'IAHN Gde Pudja Mataram',
    aliases: ['iahn', 'gde pudja', 'hindu mataram', 'mataram', 's1', 'bachelor'],
    majors: ['Pendidikan Agama Hindu', 'Ilmu Komunikasi Hindu', 'Hukum Agama Hindu', 'Manajemen Ekonomi']
  },

  // ── Major Indonesian Universities (Common Nationwide) ──
  { degree: "Bachelor's Degree", institution: 'Universitas Indonesia', aliases: ['ui', 'depok', 'jakarta', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Gadjah Mada', aliases: ['ugm', 'yogyakarta', 'jogja', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Institut Teknologi Bandung', aliases: ['itb', 'bandung', 's1'], majors: ['Teknik Informatika', 'Teknik Elektro', 'Teknik Sipil', 'Teknik Mesin', 'Arsitektur', 'Desain Komunikasi Visual', 'Manajemen', 'Matematika', 'Fisika', 'Kimia'] },
  { degree: "Bachelor's Degree", institution: 'Universitas Hasanuddin', aliases: ['unhas', 'hasanuddin', 'makassar', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Brawijaya', aliases: ['ub', 'brawijaya', 'malang', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Negeri Malang', aliases: ['um', 'malang', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Airlangga', aliases: ['unair', 'surabaya', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Negeri Yogyakarta', aliases: ['uny', 'yogyakarta', 'jogja', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Diponegoro', aliases: ['undip', 'semarang', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Padjadjaran', aliases: ['unpad', 'bandung', 's1'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: 'Universitas Udayana', aliases: ['unud', 'udayana', 'bali', 'denpasar', 's1'], majors: UNI_GENERAL_MAJORS },

  // ── Popular SMA / MA / SMK in Mataram & Lombok ──
  { degree: 'Senior High School', institution: 'SMAN 1 Mataram', aliases: ['sma', 'sman 1', 'smansa', 'mataram'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 2 Mataram', aliases: ['sma', 'sman 2', 'mataram'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 3 Mataram', aliases: ['sma', 'sman 3', 'mataram'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 4 Mataram', aliases: ['sma', 'sman 4', 'mataram'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 5 Mataram', aliases: ['sma', 'sman 5', 'smansa lima', 'mataram'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 1 Gerung', aliases: ['sma', 'sman 1', 'gerung', 'lombok barat'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 1 Narmada', aliases: ['sma', 'sman 1', 'narmada', 'lombok barat'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 1 Gunungsari', aliases: ['sma', 'sman 1', 'gunungsari', 'lombok barat'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 1 Praya', aliases: ['sma', 'sman 1', 'praya', 'lombok tengah'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'SMAN 1 Selong', aliases: ['sma', 'sman 1', 'selong', 'lombok timur'], majors: SMA_MAJORS },
  { degree: 'Senior High School', institution: 'MAN 1 Mataram', aliases: ['ma', 'man 1', 'madrasah', 'mataram'], majors: MA_MAJORS },
  { degree: 'Senior High School', institution: 'MAN 2 Mataram', aliases: ['ma', 'man 2', 'madrasah', 'mataram'], majors: MA_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 1 Mataram', aliases: ['smk', 'smkn 1', 'mataram'], majors: SMK_TECH_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 2 Mataram', aliases: ['smk', 'smkn 2', 'mataram'], majors: SMK_TECH_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 3 Mataram', aliases: ['smk', 'smkn 3', 'mataram'], majors: SMK_TECH_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 4 Mataram', aliases: ['smk', 'smkn 4', 'pariwisata', 'perhotelan', 'mataram'], majors: SMK_TOURISM_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 1 Batulayar', aliases: ['smk', 'smkn 1', 'batulayar', 'senggigi', 'perhotelan', 'lombok barat'], majors: SMK_TOURISM_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 1 Gerung', aliases: ['smk', 'smkn 1', 'gerung', 'perhotelan', 'lombok barat'], majors: [...SMK_TOURISM_MAJORS, ...SMK_TECH_MAJORS] },
  { degree: 'Vocational High School', institution: 'SMKN 1 Lembar', aliases: ['smk', 'smkn 1', 'lembar', 'lombok barat'], majors: SMK_TECH_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 2 Lembar', aliases: ['smk', 'smkn 2', 'lembar', 'perhotelan', 'lombok barat'], majors: SMK_TOURISM_MAJORS },
  { degree: 'Vocational High School', institution: 'SMKN 2 Sekotong', aliases: ['smk', 'smkn 2', 'sekotong', 'perhotelan', 'lombok barat'], majors: SMK_TOURISM_MAJORS },

  // ── Generic Levels (When school/campus not yet listed) ──
  { degree: 'Kindergarten', institution: 'Kindergarten', aliases: ['tk', 'paud', 'kindergarten'], majors: [] },
  { degree: 'Elementary School', institution: 'Elementary School', aliases: ['sd', 'mi', 'elementary'], majors: [] },
  { degree: 'Junior High School', institution: 'Junior High School', aliases: ['smp', 'mts', 'junior'], majors: [] },
  { degree: 'Senior High School', institution: 'Senior High School', aliases: ['sma', 'ma', 'high school'], majors: SMA_MAJORS },
  { degree: 'Vocational High School', institution: 'Vocational High School', aliases: ['smk', 'vocational'], majors: [...new Set([...SMK_TOURISM_MAJORS, ...SMK_TECH_MAJORS])] },
  { degree: 'Diploma Degree', institution: 'Diploma Degree', aliases: ['d1', 'd2', 'd3', 'd4', 'diploma'], majors: UNI_GENERAL_MAJORS },
  { degree: "Bachelor's Degree", institution: "Bachelor's Degree", aliases: ['s1', 'bachelor', 'sarjana'], majors: UNI_GENERAL_MAJORS },
  { degree: "Master's Degree", institution: "Master's Degree", aliases: ['s2', 'master', 'magister'], majors: UNI_GENERAL_MAJORS },
  { degree: 'Doctorate Degree', institution: 'Doctorate Degree', aliases: ['s3', 'doctorate', 'doktor', 'phd'], majors: UNI_GENERAL_MAJORS }
];

export function searchEducationInstitutions(query, limit = 12) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return EDUCATION_INSTITUTIONS.slice(0, limit);
  const tokens = q.split(/[\s,()]+/).filter(Boolean);
  const hits = [];
  for (const item of EDUCATION_INSTITUTIONS) {
    const hay = `${item.institution} ${item.degree} ${(item.aliases || []).join(' ')}`.toLowerCase();
    if (tokens.every(tok => hay.includes(tok))) {
      hits.push(item);
      if (hits.length >= limit) break;
    }
  }
  return hits;
}

export function getMajorsForInstitution(institutionName) {
  const target = String(institutionName || '').trim().toLowerCase();
  if (target) {
    const found = EDUCATION_INSTITUTIONS.find(
      item => item.institution.toLowerCase() === target || (item.aliases || []).some(a => target.includes(a) && a.length >= 2)
    );
    if (found && Array.isArray(found.majors) && found.majors.length) return found.majors;
  }
  return [...new Set([...UNI_GENERAL_MAJORS, ...SMA_MAJORS, ...SMK_TOURISM_MAJORS, ...SMK_TECH_MAJORS])];
}

export function searchMajors(institutionName, query, limit = 14) {
  const pool = getMajorsForInstitution(institutionName);
  const q = String(query || '').trim().toLowerCase();
  if (!q) return pool.slice(0, limit);
  const tokens = q.split(/[\s,()]+/).filter(Boolean);
  return pool.filter(m => {
    const ml = m.toLowerCase();
    return tokens.every(tok => ml.includes(tok));
  }).slice(0, limit);
}
