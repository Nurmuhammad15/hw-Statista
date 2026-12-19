// IELTS band hisoblash — frontend va API bir xil formuladan foydalanadi.

/** Listening/Reading: 40 ta savoldan to'g'ri javoblar -> band (Academic jadvali). */
const RAW_TABLE = [
  [39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6],
  [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5],
];

export const roundHalf = (n) => Math.round(n * 2) / 2;

export function rawToBand(correct, max = 40) {
  const raw40 = max === 40 ? correct : Math.round((correct / (max || 1)) * 40);
  for (const [min, band] of RAW_TABLE) if (raw40 >= min) return band;
  return raw40 >= 1 ? 2 : 0;
}

/** Natija uchun band: 40 savollik L/R uchun jadval, boshqalarda foizdan. */
export function resultBand(skill, correct, max) {
  if ((skill === 'listening' || skill === 'reading') && max === 40) return rawToBand(correct, 40);
  const pct = max ? (correct / max) * 100 : 0;
  return Math.min(9, roundHalf((pct / 100) * 9));
}

export const SKILLS = ['listening', 'reading', 'writing', 'speaking'];
export const HW_TYPES = ['listening', 'reading', 'writing', 'speaking', 'other'];

/** Ball qoidalari — yagona joyda. */
export const POINTS = {
  submitOnTime: 10,
  submitLate: 5,
  attendance: 10,
};
