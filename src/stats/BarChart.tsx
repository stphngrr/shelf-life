// ABOUTME: Horizontal bar chart of labeled counts, one series, with each value at its bar's tip.
// ABOUTME: Bars are decorative to screen readers; a visually hidden table carries the same numbers.

import { READ_COLOR } from './chartColors.ts'

export interface BarRow {
  label: string
  value: number
}

interface BarChartProps {
  /** Names the chart and captions its table. */
  title: string
  /** Header for the value column of the table. */
  valueHeader: string
  labelHeader: string
  rows: BarRow[]
  /** When given, each bar is a button that selects its row. */
  selection?: { selected: string; describe: (label: string) => string; onSelect: (label: string) => void }
}

export function BarChart({ title, valueHeader, labelHeader, rows, selection }: BarChartProps) {
  const max = Math.max(1, ...rows.map((row) => row.value))

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-medium text-gray-700">{title}</figcaption>
      <ul aria-hidden={selection ? undefined : true} className="flex flex-col gap-1.5">
        {rows.map((row) => {
          const bar = (
            <>
              {/* Long tag names wrap rather than being cut off, since phones can't hover for the rest. */}
              <span className="w-28 shrink-0 text-left text-sm leading-tight break-words text-gray-700 sm:w-48">
                {row.label}
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-2">
                {/* 12px thick, square at the baseline, 4px rounded at the data end. */}
                <span
                  className={`h-3 rounded-r ${READ_COLOR}`}
                  style={{ width: `${(row.value / max) * 100}%`, minWidth: row.value > 0 ? 2 : 0 }}
                />
                <span className="text-sm text-gray-900 tabular-nums">{row.value}</span>
              </span>
            </>
          )
          if (!selection) {
            return (
              <li key={row.label} className="flex items-center gap-3" title={`${row.label}: ${row.value}`}>
                {bar}
              </li>
            )
          }
          const selected = selection.selected === row.label
          return (
            <li key={row.label}>
              <button
                type="button"
                aria-label={selection.describe(row.label)}
                aria-pressed={selected}
                onClick={() => selection.onSelect(row.label)}
                className={`flex w-full items-center gap-3 rounded px-1 py-0.5 ${selected ? 'bg-gray-100' : 'hover:bg-gray-50'}`}
              >
                {bar}
              </button>
            </li>
          )
        })}
      </ul>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{labelHeader}</th>
            <th scope="col">{valueHeader}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{row.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
