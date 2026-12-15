import assert from 'node:assert/strict';
import { normalizeBirthplace } from '../js/indonesia-regions.js';

const cases = [
  // Embedded dates
  ['5 January 2009, Mataram', 'Alya Fatinah', 'Mataram'],
  ['13 Januari 2009, Mataram', 'Sheira Rahma Mutia', 'Mataram'],
  ['6 desember 2008, mataram', 'Kadek Aura', 'Mataram'],
  ['Apitaik, 19 Maret 2003', 'Alfina Damayanti', 'Apitaik'],
  ['02 09 2000', 'Muhammad Husnul', ''],
  ['08/2026/12', 'Malik Fahad', ''],
  ['7 agust 2007.', 'Raden Dika Wadi', ''],
  ['8 /2026/TAMATA PERSADA', 'Janu Iswandi', ''],

  // Comma-chained & administrative suffixes
  ['ekas buana,jerowaru,kab lotim', 'Ayu Angelina', 'Ekas Buana'],
  ['Dasan baru kecamatan keruak', 'Sari Hikmah', 'Dasan Baru'],

  // Lombok shorthand & case normalization
  ['mt. bagek', 'Mohammad Haerudin', 'Montong Bagek'],
  ['MATARAM', 'I Ketut Bagus Yuda', 'Mataram'],
  ['GULELIAT', 'Muhammad Ariwil Asrori', 'Guleliat'],
  ['sesang', 'Holawani', 'Sesang'],

  // Student name accidentally placed in birthplace
  ['Gumala Al-Ghifari ABHARI', 'Gumala Al Ghifari Abhari', ''],

  // Empty / dash values
  ['', 'Student', ''],
  ['—', 'Student', ''],
  ['-', 'Student', '']
];

for (const [raw, studentName, expected] of cases) {
  const actual = normalizeBirthplace(raw, studentName);
  assert.equal(actual, expected, `normalizeBirthplace(${JSON.stringify(raw)}, ${JSON.stringify(studentName)}) expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log(`✔ ALL ${cases.length} normalizeBirthplace unit test cases PASSED!`);
