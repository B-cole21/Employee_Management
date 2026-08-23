/** Banks available in Ethiopia — keep in sync with server/modules/core/ethiopianBanks.js */
export const ETHIOPIAN_BANKS = [
  'Commercial Bank of Ethiopia (CBE)',
  'Awash Bank',
  'Bank of Abyssinia',
  'Dashen Bank',
  'Nib International Bank',
  'Abay Bank',
  'Cooperative Bank of Oromia',
  'United Bank',
  'Zemen Bank',
  'Bunna International Bank',
  'Berhan Bank',
  'Lion International Bank',
  'Oromia International Bank',
  'Addis International Bank',
  'Hibret Bank',
  'Enat Bank',
  'Gadaa Bank',
  'ZamZam Bank',
  'Wegagen Bank',
  'Siinqee Bank',
  'Other',
];

export function resolveBankLabel(bankName, bankNameOther) {
  if (bankName === 'Other') return (bankNameOther || '').trim();
  return bankName || '';
}
