// ABOUTME: Styles that make a book's card show its status: read books fade, dismissed books go grey.
// ABOUTME: They key off the card's data-status attribute, so the card needs the `group` class.

/** For the cover: read books fade; dismissed books lose their color and fade further. */
export const STATUS_COVER_CLASSES =
  'group-data-[status=read]:opacity-50 group-data-[status=dismissed]:opacity-40 group-data-[status=dismissed]:grayscale'

/** For the title and author: dismissed books recede, staying readable (gray-500 keeps 4.5:1 contrast). */
export const STATUS_TEXT_CLASSES = 'group-data-[status=dismissed]:text-gray-500'
