// ABOUTME: One stacked bar per NPR list year: read, on hold, want to read, and dismissed, over the list's size.
// ABOUTME: A legend and a counts line name every segment, so color is never the only key; a hidden table repeats them.

import type { ListYearProgress } from '../lib/stats.ts'
import { STATUS_SEGMENTS } from './chartColors.ts'

const TITLE = 'Progress through each NPR list'

function describeProgress(progress: ListYearProgress): string {
  const parts = STATUS_SEGMENTS.filter(({ key }) => progress[key] > 0).map(
    ({ key, label }) => `${progress[key]} ${label.toLowerCase()}`,
  )
  const marked = parts.length > 0 ? parts.join(' · ') : 'none marked'
  return `${marked} of ${progress.total}`
}

export function ListProgressChart({ lists }: { lists: ListYearProgress[] }) {
  return (
    <figure className="flex flex-col gap-3">
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700">
        {STATUS_SEGMENTS.map(({ key, label, color }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color}`} />
            {label}
          </li>
        ))}
      </ul>
      <ul aria-hidden="true" className="flex flex-col gap-3">
        {lists.map((progress) => (
          <li key={progress.year} className="flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-sm text-gray-700">{progress.year}</span>
              {/* The track is the list's unmarked books; segments are separated by 2px gaps. */}
              <div className="flex h-3 flex-1 gap-0.5 overflow-hidden rounded-r bg-gray-100">
                {STATUS_SEGMENTS.filter(({ key }) => progress[key] > 0).map(({ key, label, color }) => (
                  <span
                    key={key}
                    title={`${progress[key]} ${label.toLowerCase()}`}
                    className={color}
                    style={{ width: `${(progress[key] / progress.total) * 100}%` }}
                  />
                ))}
              </div>
            </div>
            <span className="pl-15 text-xs text-gray-600">{describeProgress(progress)}</span>
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>{TITLE}</caption>
        <thead>
          <tr>
            <th scope="col">List</th>
            {STATUS_SEGMENTS.map(({ key, label }) => (
              <th key={key} scope="col">
                {label}
              </th>
            ))}
            <th scope="col">Books</th>
          </tr>
        </thead>
        <tbody>
          {lists.map((progress) => (
            <tr key={progress.year}>
              <th scope="row">{progress.year}</th>
              {STATUS_SEGMENTS.map(({ key }) => (
                <td key={key}>{progress[key]}</td>
              ))}
              <td>{progress.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
