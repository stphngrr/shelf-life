// ABOUTME: Styles that make a book's card show its status: on hold fades to purple, read to green, dismissed goes grey.
// ABOUTME: They key off the card's data-status attribute, so the card needs the `group` class.

/**
 * For the frame around the cover: on-hold and read books get a colored background, which shows through the
 * faded cover, and a border of the same color (purple for on hold, green for read).
 */
// Tailwind reads "_" in brackets as a space, so on_hold's underscore is escaped; String.raw keeps the backslash.
export const STATUS_COVER_FRAME_CLASSES =
  String.raw`group-data-[status=on\_hold]:bg-purple-200 group-data-[status=on\_hold]:ring-2 group-data-[status=on\_hold]:ring-purple-600 ` +
  'group-data-[status=read]:bg-green-200 group-data-[status=read]:ring-2 group-data-[status=read]:ring-green-600'

/** For the cover: on-hold and read books fade toward the frame's color; dismissed books lose their color and fade further. */
export const STATUS_COVER_CLASSES =
  String.raw`group-data-[status=on\_hold]:opacity-50 group-data-[status=read]:opacity-50 ` +
  'group-data-[status=dismissed]:opacity-40 group-data-[status=dismissed]:grayscale'

/** For the title and author: dismissed books recede, staying readable (gray-500 keeps 4.5:1 contrast). */
export const STATUS_TEXT_CLASSES = 'group-data-[status=dismissed]:text-gray-500'
