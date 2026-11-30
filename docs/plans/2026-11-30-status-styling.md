# Status styling

Backlog item "Status styling" from the design spec §10 (the on-hold style
waits for the library hold status).

## Design

- Each book card (grid) and row (list) carries `data-status` with the book's
  status (`want_to_read`, `read`, `dismissed`), or none when unmarked. Styles
  key off it with Tailwind `group-data-[status=…]` variants, so tests can
  check the state a card presents without asserting CSS classes.
- Read: cover faded to 50% opacity over a light green frame, so it fades
  toward green, with a green border (`ring-2 ring-green-600`).
- Dismissed: cover black-and-white at 40% opacity; title and author in
  `gray-500` (kept at ≥4.5:1 contrast on white rather than a lighter grey).
- Want to read and unmarked: unchanged, full color.
- Status badge on cards and rows becomes a colored pill: Want to read blue,
  Read green, Dismissed grey. Its text is unchanged ("Read · ★ 3.75").
- Quick-mark buttons are never faded: they must look as tappable as they are.
- Later, with the library hold status: its own pill color and no fading.

## Steps (TDD)

1. Integration tests (real app): cards in grid and list carry the right
   `data-status` for unmarked, want to read, read, and dismissed books, and it
   follows a quick mark. Then implement `data-status` and the styles.
2. Status pill colors in `StatusBadge`.
3. Visual check: screenshots on phone and desktop in both views, with one book
   of each status; no console problems.
4. Spec: describe it in §5 and update the §10 backlog item to leave only the
   on-hold style.
