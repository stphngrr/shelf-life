// ABOUTME: The reading stats page: totals, reading over time, progress through each NPR list, tags, formats, ratings.
// ABOUTME: Computed in the browser from the books and statuses the app already loads.

import { useMemo, useState, type ReactNode } from 'react'
import { useBooks } from '../books/useBooks.ts'
import {
  listProgress,
  ratingSummary,
  readFormats,
  readingTotals,
  readsByMonth,
  readsByTag,
  readsByYear,
} from '../lib/stats.ts'
import { READ_FORMAT_LABELS } from '../lib/statusLabels.ts'
import { READ_FORMATS } from '../types/catalog.ts'
import { BarChart } from './BarChart.tsx'
import { ListProgressChart } from './ListProgressChart.tsx'
import { MonthChart } from './MonthChart.tsx'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-gray-200 p-3">
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="text-2xl font-semibold">{value}</dd>
    </div>
  )
}

function describeUndated(count: number): string {
  return count === 1 ? '1 read book has no date read.' : `${count} read books have no date read.`
}

export function StatsPage({ userId }: { userId: string }) {
  const books = useBooks(userId)
  const [chosenYear, setChosenYear] = useState<number | null>(null)

  const stats = useMemo(() => {
    const list = books.books
    return {
      totals: readingTotals(list),
      byYear: readsByYear(list),
      lists: listProgress(list),
      tags: readsByTag(list),
      formats: readFormats(list),
      ratings: ratingSummary(list),
    }
  }, [books.books])

  if (books.state === 'loading') return <p className="text-gray-600">Loading your stats…</p>
  if (books.state === 'failed') {
    return (
      <p role="alert" className="text-red-700">
        {books.message}
      </p>
    )
  }

  const { totals, byYear, lists, tags, formats, ratings } = stats
  const nothingRead = totals.read === 0
  // The latest year with dated reads, until the reader picks another.
  const monthYear = chosenYear ?? byYear.years[0]?.year ?? null

  return (
    // Bars far wider than this are hard to read against their labels.
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Read" value={String(totals.read)} />
        <StatTile label="Want to read" value={String(totals.wantToRead)} />
        <StatTile label="On hold" value={String(totals.onHold)} />
        <StatTile
          label="Average rating"
          value={ratings.averageStars === null ? '—' : `${ratings.averageStars.toFixed(1)} ★`}
        />
      </dl>

      <Section title="Reading over time">
        {nothingRead ? (
          <p className="text-gray-600">Nothing read yet. Mark books as read to see your reading here.</p>
        ) : (
          <>
            {byYear.years.length > 0 && (
              <BarChart
                title="Books read per year"
                labelHeader="Year"
                valueHeader="Books read"
                rows={byYear.years.map(({ year, count }) => ({ label: String(year), value: count }))}
                selection={{
                  selected: String(monthYear),
                  describe: (label) => `Show ${label} by month`,
                  onSelect: (label) => setChosenYear(Number(label)),
                }}
              />
            )}
            {byYear.undated > 0 && <p className="text-sm text-gray-600">{describeUndated(byYear.undated)}</p>}
            {monthYear !== null && <MonthChart year={monthYear} counts={readsByMonth(books.books, monthYear)} />}
          </>
        )}
      </Section>

      <Section title="Progress through NPR’s lists">
        <ListProgressChart lists={lists} />
      </Section>

      {!nothingRead && (
        <>
          <Section title="What you read">
            <BarChart
              title="Books read per tag"
              labelHeader="Tag"
              valueHeader="Books read"
              rows={tags.map(({ tag, count }) => ({ label: tag, value: count }))}
            />
          </Section>

          <Section title="Formats and ratings">
            <BarChart
              title="Books read by format"
              labelHeader="Format"
              valueHeader="Books read"
              rows={[
                ...READ_FORMATS.map((format) => ({ label: READ_FORMAT_LABELS[format], value: formats[format] })),
                { label: 'Not set', value: formats.notSet },
              ]}
            />
            <BarChart
              title="Rated books by stars"
              labelHeader="Stars"
              valueHeader="Books"
              rows={ratings.byStars.map(({ stars, count }) => ({ label: `${stars} ★`, value: count }))}
            />
          </Section>
        </>
      )}
    </div>
  )
}
