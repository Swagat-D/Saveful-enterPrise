/** Australian Business Number: 11 digits with a checksum. The server checks it again. */
const WEIGHTS = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];

/** The digits only. */
export const abnDigits = (text: string | null | undefined): string => (text ?? "").replace(/\D/g, "");

export function isValidAbn(text: string): boolean {
  const digits = abnDigits(text);
  if (digits.length !== 11) return false;
  const sum = WEIGHTS.reduce((total, weight, index) => total + weight * (Number(digits[index]) - (index === 0 ? 1 : 0)), 0);
  return sum % 89 === 0;
}

/** "51 824 753 556". An unfinished number stays as typed. */
export function formatAbn(text: string | null | undefined): string {
  const digits = abnDigits(text);
  return digits.length === 11 ? `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}` : (text ?? "");
}
