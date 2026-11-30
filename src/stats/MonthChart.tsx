// ABOUTME: Column chart of books read in each month of one year, with each count on its column's cap.
// ABOUTME: Columns are decorative to screen readers; a visually hidden table carries the same numbers.

import { READ_COLOR } from './chartColors.ts'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The plot's height in pixels; the month labels sit below it. */
const PLOT_HEIGHT = 96

export function MonthChart({ year, counts }: { year: number; counts: number[] }) {
  const title = `Books read in ${year}, by month`
  const max = Math.max(1, ...counts)

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-medium text-gray-700">{title}</figcaption>
      <div aria-hidden="true" className="grid grid-cols-12 gap-1">
        {counts.map((count, month) => (
          <div key={MONTHS[month]} className="flex flex-col items-center gap-1" title={`${MONTHS[month]}: ${count}`}>
            <div className="flex w-full flex-col items-center justify-end border-b border-gray-200" style={{ height: PLOT_HEIGHT }}>
              {count > 0 && <span className="text-xs text-gray-900 tabular-nums">{count}</span>}
              {/* At most 24px wide, square at the baseline, 4px rounded at the top. */}
              <div
                className={`w-full max-w-6 rounded-t ${READ_COLOR}`}
                style={{ height: `${(count / max) * (PLOT_HEIGHT - 18)}px` }}
              />
            </div>
            <span className="text-[11px] text-gray-500">{MONTHS[month]}</span>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Books read</th>
          </tr>
        </thead>
        <tbody>
          {counts.map((count, month) => (
            <tr key={MONTHS[month]}>
              <th scope="row">{MONTHS[month]}</th>
              <td>{count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
