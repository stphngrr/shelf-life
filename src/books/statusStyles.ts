// ABOUTME: Styles that make a book's card show its status: on hold is framed, read fades to green, dismissed goes grey.
// ABOUTME: They key off the card's data-status attribute, so the card needs the `group` class.

/**
 * For the frame around the cover: on-hold books get a purple border at full color; read books get a green
 * background, which shows through the faded cover, and border.
 */
export const STATUS_COVER_FRAME_CLASSES =
  'group-data-[status=on_hold]:ring-2 group-data-[status=on_hold]:ring-purple-600 ' +
  'group-data-[status=read]:bg-green-200 group-data-[status=read]:ring-2 group-data-[status=read]:ring-green-600'

/** For the cover: read books fade (toward the frame's green); dismissed books lose their color and fade further. */
export const STATUS_COVER_CLASSES =
  'group-data-[status=read]:opacity-50 group-data-[status=dismissed]:opacity-40 group-data-[status=dismissed]:grayscale'

/** For the title and author: dismissed books recede, staying readable (gray-500 keeps 4.5:1 contrast). */
export const STATUS_TEXT_CLASSES = 'group-data-[status=dismissed]:text-gray-500'
