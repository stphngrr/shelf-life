// ABOUTME: Colors for the stats charts, keyed to what each mark means.
// ABOUTME: The status colors were checked with the dataviz palette validator for colorblind separation.

/** Single-series charts are all about books read, so they wear the Read green. */
export const READ_COLOR = 'bg-[#00a63e]'

/**
 * The stacked list-progress bar, in this order. Light purple beside deep blue keeps on hold and want to read
 * apart for colorblind readers (purple-600 beside blue-600 did not); grey deliberately recedes for dismissed.
 */
export const STATUS_SEGMENTS = [
  { key: 'read', label: 'Read', color: 'bg-[#00a63e]' },
  { key: 'onHold', label: 'On hold', color: 'bg-[#c27aff]' },
  { key: 'wantToRead', label: 'Want to read', color: 'bg-[#1447e6]' },
  { key: 'dismissed', label: 'Dismissed', color: 'bg-[#99a1af]' },
] as const
