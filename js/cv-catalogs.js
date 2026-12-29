// TopsCore LMS — CV Maker Curated Catalogs & Live School Lookup (Zero-Egress)
// 1. Live SD/SMP/SMA lookup via public free API (api-sekolah-kita.pages.dev -> fallback api-sekolah-indonesia.vercel.app) with sessionStorage cache.
// 2. Curated Indonesian Universities, Companies, Job Positions, and Soft/Hard/Language Skills.

export const MONTHS = [
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' }
];

export const EDU_LEVELS = [
  { key: 'SD', label: 'Elementary (SD)', minAge: 6 },
  { key: 'SMP', label: 'Junior High (SMP)', minAge: 12 },
  { key: 'SMA', label: 'Senior High (SMA/SMK)', minAge: 15 },
  { key: 'D3', label: 'Diploma (D3)', minAge: 18 },
  { key: 'S1', label: 'Bachelor (S1)', minAge: 18 },
  { key: 'S2', label: 'Master (S2)', minAge: 21 },
  { key: 'S3', label: 'Doctorate (S3)', minAge: 24 }
];

export const INDONESIAN_UNIVERSITIES = [
  'Universitas Indonesia (UI)',
  'Institut Teknologi Bandung (ITB)',
  'Universitas Gadjah Mada (UGM)',
  'Institut Pertanian Bogor (IPB University)',
  'Institut Teknologi Sepuluh Nopember (ITS)',
  'Universitas Airlangga (UNAIR)',
  'Universitas Padjadjaran (UNPAD)',
  'Universitas Diponegoro (UNDIP)',
  'Universitas Brawijaya (UB)',
  'Universitas Hasanuddin (UNHAS)',
  'Universitas Sebelas Maret (UNS)',
  'Universitas Pendidikan Indonesia (UPI)',
  'Universitas Negeri Yogyakarta (UNY)',
  'Universitas Negeri Malang (UM)',
  'Universitas Negeri Jakarta (UNJ)',
  'Universitas Negeri Semarang (UNNES)',
  'Universitas Negeri Surabaya (UNESA)',
  'Universitas Negeri Makassar (UNM)',
  'Universitas Negeri Medan (UNIMED)',
  'Universitas Negeri Padang (UNP)',
  'Universitas Mataram (UNRAM)',
  'Universitas Udayana (UNUD)',
  'Universitas Pendidikan Ganesha (UNDIKSHA)',
  'Universitas Islam Negeri Mataram (UIN Mataram)',
  'Universitas Islam Negeri Syarif Hidayatullah Jakarta',
  'Universitas Islam Negeri Sunan Kalijaga Yogyakarta',
  'Universitas Islam Negeri Maulana Malik Ibrahim Malang',
  'Universitas Islam Negeri Sunan Gunung Djati Bandung',
  'Universitas Islam Negeri Alauddin Makassar',
  'Universitas Muhammadiyah Mataram (UMMAT)',
  'Universitas Muhammadiyah Yogyakarta (UMY)',
  'Universitas Muhammadiyah Malang (UMM)',
  'Universitas Muhammadiyah Surakarta (UMS)',
  'Universitas Islam Indonesia (UII)',
  'Universitas Telkom (Tel-U)',
  'Universitas Bina Nusantara (BINUS University)',
  'Universitas Pelita Harapan (UPH)',
  'Universitas Atma Jaya Yogyakarta',
  'Universitas Katolik Indonesia Atma Jaya',
  'Universitas Tarumanagara (UNTAR)',
  'Universitas Trisakti',
  'Universitas Gunadarma',
  'Universitas Dian Nuswantoro (UDINUS)',
  'Universitas Kristen Petra',
  'Universitas Surabaya (UBAYA)',
  'Universitas Ciputra Surabaya',
  'Universitas Sanata Dharma',
  'Universitas Warmadewa',
  'Universitas Bumigora Mataram',
  'Universitas Hamzanwadi Lombok Timur',
  'Universitas Nahdlatul Wathan Mataram',
  'Universitas Teknologi Sumbawa (UTS)',
  'Universitas Nusa Cendana (UNDANA)',
  'Universitas Andalas (UNAND)',
  'Universitas Sriwijaya (UNSRI)',
  'Universitas Syiah Kuala (USK)',
  'Universitas Sumatera Utara (USU)',
  'Universitas Riau (UNRI)',
  'Universitas Lampung (UNILA)',
  'Universitas Jenderal Soedirman (UNSOED)',
  'Universitas Jember (UNEJ)',
  'Universitas Tanjungpura (UNTAN)',
  'Universitas Mulawarman (UNMUL)',
  'Universitas Lambung Mangkurat (ULM)',
  'Universitas Sam Ratulangi (UNSRAT)',
  'Universitas Pattimura (UNPATTI)',
  'Universitas Cenderawasih (UNCEN)',
  'Politeknik Pariwisata Lombok (Poltekpar Lombok)',
  'Politeknik Pariwisata Bali (Poltekpar Bali)',
  'Politeknik Pariwisata NHI Bandung',
  'Politeknik Pariwisata Makassar',
  'Politeknik Negeri Jakarta (PNJ)',
  'Politeknik Negeri Bandung (POLBAN)',
  'Politeknik Negeri Bali (PNB)',
  'Politeknik Elektronika Negeri Surabaya (PENS)',
  'Politeknik Negeri Malang (POLINEMA)',
  'Politeknik Negeri Semarang (POLINES)',
  'Sekolah Tinggi Pariwisata Trisakti',
  'Sekolah Tinggi Pariwisata AMPTA Yogyakarta',
  'Sekolah Tinggi Ilmu Ekonomi (STIE) AMM Mataram',
  'Institut Pariwisata dan Bisnis Internasional (IPBI Bali)',
  'Universitas Terbuka (UT)',
  'Cake English Course (CEC) — Intensive English Program'
];

export const SKILL_CATALOG = {
  'Soft Skills': [
    'Communication',
    'English Communication',
    'Public Speaking',
    'Teamwork & Collaboration',
    'Customer Service',
    'Problem Solving',
    'Time Management',
    'Leadership',
    'Adaptability',
    'Emotional Intelligence',
    'Active Listening',
    'Critical Thinking',
    'Attention to Detail',
    'Conflict Resolution',
    'Negotiation',
    'Work Ethic & Discipline',
    'Creativity',
    'Cross-Cultural Awareness',
    'Decision Making',
    'Stress Management',
    'Hospitality Mindset',
    'Presentation Skills'
  ],
  'Hard Skills': [
    'Front Office Operations',
    'Guest Relations & Check-In',
    'Reservation Systems (Opera PMS)',
    'Food & Beverage Service',
    'Housekeeping Standards',
    'Barista & Coffee Preparation',
    'Culinary & Kitchen Basics',
    'Tour Guiding & Itinerary Planning',
    'Event & Banquet Coordination',
    'Cashier & POS Operation',
    'Inventory & Stock Management',
    'Sales & Upselling',
    'Digital Marketing & Social Media',
    'Content Writing & Copywriting',
    'Data Entry & Administration',
    'Bookkeeping & Basic Accounting',
    'Teaching & Tutoring English',
    'Translation (EN–ID)',
    'Graphic Design (Canva)',
    'Video Editing (CapCut / Premiere)',
    'Photography',
    'Basic Web Development (HTML/CSS)',
    'Troubleshooting & IT Support',
    'Project Management'
  ],
  'Digital & Languages': [
    'Microsoft Word',
    'Microsoft Excel',
    'Microsoft PowerPoint',
    'Google Workspace (Docs/Sheets/Slides)',
    'Email & Calendar Management',
    'Indonesian (Native)',
    'English (Basic / A2)',
    'English (Intermediate / B1)',
    'English (Upper-Intermediate / B2)',
    'English (Advanced / C1)',
    'Arabic (Basic)',
    'Japanese (Basic)',
    'Mandarin (Basic)',
    'Korean (Basic)'
  ]
};

export const ALL_SKILLS_FLAT = Object.entries(SKILL_CATALOG).flatMap(([category, items]) =>
  items.map(name => ({ name, category }))
);

export const COMPANY_CATALOG = [
  // Hospitality — Lombok, Bali & National
  'Sheraton Senggigi Beach Resort',
  'Holiday Resort Lombok',
  'Merumatta Senggigi Lombok',
  'Katamaran Hotel & Resort Lombok',
  'Aruna Senggigi Resort & Convention',
  'Sudamala Resort Senggigi',
  'Qunci Villas Lombok',
  'The Oberoi Beach Resort Lombok',
  'Novotel Lombok Resort & Villas',
  'Pullman Lombok Merujani Mandalika',
  'Raja Hotel Kuta Mandalika',
  'Jiva Resort Mandalika',
  'Hotel Santika Mataram',
  'Aston Inn Mataram',
  'Lombok Astoria Hotel',
  'Golden Palace Hotel Lombok',
  'Prime Park Hotel Mataram',
  'Lombok Garden Hotel',
  'Favehotel Langko Mataram',
  'Mulia Resort & Villas Bali',
  'The Ritz-Carlton Bali',
  'Grand Hyatt Bali',
  'Ayana Resort Bali',
  'Alila Villas Uluwatu',
  'Four Seasons Resort Bali',
  'Marriott International Indonesia',
  'Hilton Bali Resort',
  'Kempinski The Apurva Bali',
  'Archipelago International (Aston / Fave / Harper)',
  'Accor Indonesia (Novotel / Ibis / Mercure)',
  'Santika Indonesia Hotels & Resorts',
  // Tourism, Aviation & Transport
  'Garuda Indonesia',
  'Citilink Indonesia',
  'Lion Air Group',
  'Angkasa Pura Indonesia (InJourney Airports)',
  'PT Kereta Api Indonesia (KAI)',
  'Blue Bird Group',
  'Traveloka',
  'Tiket.com',
  'Panorama JTB Tours',
  // BUMN, Banking & Telecom
  'PT Bank Rakyat Indonesia (BRI)',
  'PT Bank Mandiri (Persero) Tbk',
  'PT Bank Negara Indonesia (BNI)',
  'PT Bank Central Asia (BCA)',
  'PT Bank Syariah Indonesia (BSI)',
  'PT Bank NTB Syariah',
  'PT Telkom Indonesia',
  'PT Telkomsel',
  'PT PLN (Persero)',
  'PT Pertamina (Persero)',
  'PT Pos Indonesia',
  'PT Pegadaian',
  // Retail, F&B & E-Commerce
  'Starbucks Indonesia',
  'KFC Indonesia',
  'McDonald\'s Indonesia',
  'J.CO Donuts & Coffee',
  'Kopi Kenangan',
  'Janji Jiwa',
  'Pizza Hut Indonesia',
  'PT Indomarco Prismatama (Indomaret)',
  'PT Sumber Alfaria Trijaya (Alfamart)',
  'Lombok Epicentrum Mall',
  'Uniqlo Indonesia',
  'Tokopedia',
  'Shopee Indonesia',
  'GoTo (Gojek)',
  'Grab Indonesia',
  // Education & Training
  'Cake English Course (CEC)',
  'Top English Class (TOP)',
  'EF English First',
  'Wall Street English Indonesia',
  'Ruangguru',
  'Other (Verified Local Business)'
];

export const JOB_POSITION_CATALOG = [
  'Front Office Receptionist',
  'Guest Relations Officer (GRO)',
  'Bellboy / Concierge',
  'Reservation Agent',
  'Room Attendant / Housekeeping',
  'Housekeeping Supervisor',
  'Waiter / Waitress (F&B Server)',
  'Bartender / Barista',
  'Restaurant Supervisor',
  'Kitchen Staff / Commis Chef',
  'Pastry / Bakery Assistant',
  'Banquet & Event Crew',
  'Tour Guide',
  'Tour Leader',
  'Travel Consultant',
  'Airport Ground Staff',
  'Cabin Crew / Flight Attendant',
  'Customer Service Representative',
  'Call Center Agent',
  'Sales Executive / Associate',
  'Store Crew / Cashier',
  'Warehouse / Inventory Staff',
  'Administrative Assistant',
  'HR / Recruitment Assistant',
  'Accounting / Finance Staff',
  'Social Media Specialist',
  'Content Creator',
  'Digital Marketing Staff',
  'Graphic Designer',
  'Photographer / Videographer',
  'English Tutor / Teacher',
  'Translator / Interpreter',
  'IT Support Technician',
  'Data Entry Operator',
  'Intern / Trainee',
  'Volunteer Staff'
];

const _schoolSearchCache = new Map();

/**
 * Search real Indonesian SD/SMP/SMA/SMK schools via public free APIs with session caching.
 * Returns normalized list: [{ name, npsn, city, province, level }]
 */
export async function searchIndonesianSchools(query, levelKey) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  const normLevel = ['SD', 'SMP', 'SMA', 'SMK'].includes(String(levelKey || '').toUpperCase())
    ? String(levelKey).toUpperCase()
    : '';
  const cacheKey = `${normLevel}::${q.toLowerCase()}`;
  if (_schoolSearchCache.has(cacheKey)) return _schoolSearchCache.get(cacheKey);
  try {
    const raw = sessionStorage.getItem(`sc_${cacheKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) {
        _schoolSearchCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  } catch (_) {}

  let results = [];
  // Primary: api-sekolah-kita.pages.dev
  try {
    const url = `https://api-sekolah-kita.pages.dev/api/sekolah?keyword=${encodeURIComponent(q)}${normLevel ? `&bentuk=${normLevel}` : ''}`;
    const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined });
    if (res.ok) {
      const json = await res.json();
      const rows = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : (Array.isArray(json?.dataSekolah) ? json.dataSekolah : []));
      results = rows.slice(0, 15).map(r => ({
        name: String(r.nama || r.sekolah || r.name || '').trim(),
        npsn: String(r.npsn || '').trim(),
        city: String(r.kabupaten_kota || r.kabupaten || r.kota || '').trim(),
        province: String(r.propinsi || r.provinsi || '').trim(),
        level: String(r.bentuk || r.bentuk_pendidikan || normLevel || '').trim()
      })).filter(r => r.name);
    }
  } catch (_) {}

  // Fallback: api-sekolah-indonesia.vercel.app
  if (results.length === 0) {
    try {
      const url = `https://api-sekolah-indonesia.vercel.app/sekolah/s?sekolah=${encodeURIComponent(q)}&page=1&perPage=15`;
      const res = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined });
      if (res.ok) {
        const json = await res.json();
        const rows = Array.isArray(json?.dataSekolah) ? json.dataSekolah : [];
        results = rows
          .filter(r => !normLevel || String(r.bentuk || '').toUpperCase().includes(normLevel) || (normLevel === 'SMA' && /SMK|MA/i.test(r.bentuk || '')))
          .slice(0, 15)
          .map(r => ({
            name: String(r.sekolah || r.nama || '').trim(),
            npsn: String(r.npsn || '').trim(),
            city: String(r.kabupaten_kota || '').trim(),
            province: String(r.propinsi || '').trim(),
            level: String(r.bentuk || normLevel || '').trim()
          }))
          .filter(r => r.name);
      }
    } catch (_) {}
  }

  if (results.length) {
    _schoolSearchCache.set(cacheKey, results);
    try { sessionStorage.setItem(`sc_${cacheKey}`, JSON.stringify(results)); } catch (_) {}
  }
  return results;
}

/**
 * Compute student age from DOB string (YYYY-MM-DD or similar). Returns null if unknown.
 */
export function computeAgeFromDob(dobStr) {
  if (!dobStr) return null;
  const d = new Date(dobStr);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age >= 0 && age < 120 ? age : null;
}

/**
 * Age-based education tier constraints:
 * - maxLevelIdx: highest level student can legitimately have at their age
 * - minRequiredLevelIdx: minimum required level (capped at SMA for adults per user spec)
 */
export function getEducationRulesForAge(age) {
  if (age === null || age === undefined) {
    return { age: null, allowedKeys: ['SD', 'SMP', 'SMA', 'D3', 'S1', 'S2', 'S3'], minRequiredKey: 'SMA' };
  }
  if (age <= 12) return { age, allowedKeys: ['SD'], minRequiredKey: 'SD' };
  if (age <= 15) return { age, allowedKeys: ['SD', 'SMP'], minRequiredKey: 'SMP' };
  if (age <= 18) return { age, allowedKeys: ['SD', 'SMP', 'SMA'], minRequiredKey: 'SMA' };
  if (age <= 21) return { age, allowedKeys: ['SD', 'SMP', 'SMA', 'D3', 'S1'], minRequiredKey: 'SMA' };
  if (age <= 24) return { age, allowedKeys: ['SD', 'SMP', 'SMA', 'D3', 'S1', 'S2'], minRequiredKey: 'SMA' };
  return { age, allowedKeys: ['SD', 'SMP', 'SMA', 'D3', 'S1', 'S2', 'S3'], minRequiredKey: 'SMA' };
}

/**
 * Validate chronological order & zero overlap across Work Experience entries.
 * Returns error message string or '' if valid.
 */
export function validateExperiencePeriods(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return '';
  const ranges = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i] || {};
    if (!e.company && !e.role && !e.startYear) continue;
    const sm = Number(e.startMonth || 1);
    const sy = Number(e.startYear || 0);
    if (!sy) return `Experience #${i + 1}: Please select Start Month & Year.`;
    const startVal = sy * 12 + sm;
    const isPresent = Boolean(e.isCurrent);
    let endVal = new Date().getFullYear() * 12 + (new Date().getMonth() + 1);
    if (!isPresent) {
      const em = Number(e.endMonth || 12);
      const ey = Number(e.endYear || 0);
      if (!ey) return `Experience #${i + 1}: Please select End Month & Year (or mark Current).`;
      endVal = ey * 12 + em;
    }
    if (endVal < startVal) return `Experience #${i + 1}: End date cannot be earlier than Start date.`;
    ranges.push({ idx: i + 1, startVal, endVal, company: e.company || `#${i + 1}` });
  }
  ranges.sort((a, b) => a.startVal - b.startVal);
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i].startVal < ranges[i - 1].endVal) {
      return `Date overlap detected between Experience #${ranges[i - 1].idx} and #${ranges[i].idx}.`;
    }
  }
  return '';
}
