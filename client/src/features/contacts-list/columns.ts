/** The columns the user can switch off from the Columns menu. Name is always shown. */
export const COLUMNS = [
  { key: 'company', label: 'Company' },
  { key: 'phone', label: 'Phone' },
  { key: 'tags', label: 'Tags' },
  { key: 'created', label: 'Created' },
] as const;

export type ColumnKey = (typeof COLUMNS)[number]['key'];
