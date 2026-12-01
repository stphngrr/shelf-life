// ABOUTME: Tests for matching books against the browse filters: years, tags, status, and search.
// ABOUTME: Years and lengths combine with OR, tags with AND unless set to match any, excluded tags never; search spans all years.

import type { BookStatus } from '../types/catalog.ts'
import {
  bookLength,
  cycleTag,
  DEFAULT_FILTERS,
  filterBooks,
  isStatusIncluded,
  matchesFilters,
  toggleStatusFilter,
  type FilterableBook,
  type Filters,
} from './filters.ts'

type BookOverrides = Partial<Omit<FilterableBook, 'status'>> & { status?: BookStatus | null }

function book({ status = null, ...overrides }: BookOverrides = {}): FilterableBook {
  return {
    title: 'A Title',
    author: 'An Author',
    year: 2024,
    tags: ['fiction'],
    note: null,
    pageCount: 300,
    ...overrides,
    status: status ? { status } : null,
  }
}

function filters(overrides: Partial<Filters> = {}): Filters {
  return { ...DEFAULT_FILTERS, ...overrides }
}

describe('DEFAULT_FILTERS', () => {
  it('shows every year and every status except dismissed', () => {
    expect(DEFAULT_FILTERS).toEqual({
      years: [],
      tags: [],
      tagMatch: 'all',
      excludedTags: [],
      lengths: [],
      statuses: ['unmarked', 'want_to_read', 'on_hold', 'read'],
      search: '',
    })
  })

  it.each([null, 'want_to_read', 'on_hold', 'read'] as const)('matches a book whose status is %s', (status) => {
    expect(matchesFilters(book({ status }), DEFAULT_FILTERS)).toBe(true)
  })

  it('hides dismissed books', () => {
    expect(matchesFilters(book({ status: 'dismissed' }), DEFAULT_FILTERS)).toBe(false)
  })
})

describe('year filter', () => {
  it('matches only the selected year', () => {
    expect(matchesFilters(book({ year: 2024 }), filters({ years: [2024] }))).toBe(true)
    expect(matchesFilters(book({ year: 2023 }), filters({ years: [2024] }))).toBe(false)
  })

  it('matches any of several selected years', () => {
    expect(matchesFilters(book({ year: 2023 }), filters({ years: [2023, 2024] }))).toBe(true)
  })
})

describe('tag filter', () => {
  const mystery = book({ tags: ['fiction', 'mysteries & thrillers'] })

  it('matches a book with the selected tag', () => {
    expect(matchesFilters(mystery, filters({ tags: ['fiction'] }))).toBe(true)
  })

  it('requires every selected tag', () => {
    expect(matchesFilters(mystery, filters({ tags: ['fiction', 'mysteries & thrillers'] }))).toBe(true)
    expect(matchesFilters(mystery, filters({ tags: ['fiction', 'love & romance'] }))).toBe(false)
  })

  describe('when matching any tag', () => {
    it('matches a book with at least one selected tag', () => {
      expect(matchesFilters(mystery, filters({ tags: ['love & romance', 'fiction'], tagMatch: 'any' }))).toBe(true)
    })

    it('rejects a book with none of the selected tags', () => {
      expect(matchesFilters(mystery, filters({ tags: ['love & romance', 'poetry'], tagMatch: 'any' }))).toBe(false)
    })

    it('matches every book when no tags are selected', () => {
      expect(matchesFilters(book({ tags: [] }), filters({ tags: [], tagMatch: 'any' }))).toBe(true)
    })

    it('still applies the year and status filters', () => {
      const anyTag: Partial<Filters> = { tags: ['fiction', 'poetry'], tagMatch: 'any' }
      expect(matchesFilters(mystery, filters({ ...anyTag, years: [2013] }))).toBe(false)
      expect(matchesFilters(book({ ...mystery, status: 'dismissed' }), filters({ ...anyTag }))).toBe(false)
    })
  })
})

describe('bookLength', () => {
  it.each([
    [10, 'short'],
    [249, 'short'],
    [250, 'medium'],
    [399, 'medium'],
    [400, 'long'],
    [1200, 'long'],
    [null, 'unknown'],
  ] as const)('calls %s pages %s', (pageCount, length) => {
    expect(bookLength(pageCount)).toBe(length)
  })
})

describe('length filter', () => {
  it('shows every length when none is chosen', () => {
    expect(matchesFilters(book({ pageCount: null }), filters({ lengths: [] }))).toBe(true)
  })

  it('matches any of the chosen lengths', () => {
    const chosen = filters({ lengths: ['short', 'unknown'] })

    expect(matchesFilters(book({ pageCount: 180 }), chosen)).toBe(true)
    expect(matchesFilters(book({ pageCount: null }), chosen)).toBe(true)
    expect(matchesFilters(book({ pageCount: 320 }), chosen)).toBe(false)
  })

  it('still applies while searching', () => {
    const baldwin = book({ title: 'Baldwin: A Love Story', pageCount: 688 })

    expect(matchesFilters(baldwin, filters({ search: 'baldwin', lengths: ['short'] }))).toBe(false)
    expect(matchesFilters(baldwin, filters({ search: 'baldwin', lengths: ['long'] }))).toBe(true)
  })
})

describe('excluded tags', () => {
  const kidsBook = book({ tags: ['fiction', 'kids’ books'] })

  it('rejects a book with an excluded tag', () => {
    expect(matchesFilters(kidsBook, filters({ excludedTags: ['kids’ books'] }))).toBe(false)
  })

  it('keeps a book with none of the excluded tags', () => {
    expect(matchesFilters(kidsBook, filters({ excludedTags: ['poetry', 'nonfiction'] }))).toBe(true)
  })

  it('rejects a book with an excluded tag even when it has every included tag', () => {
    expect(matchesFilters(kidsBook, filters({ tags: ['fiction'], excludedTags: ['kids’ books'] }))).toBe(false)
  })

  it('rejects a book with an excluded tag when matching any included tag', () => {
    const anyOf = { tags: ['fiction', 'poetry'], tagMatch: 'any' } as Partial<Filters>
    expect(matchesFilters(kidsBook, filters({ ...anyOf, excludedTags: ['kids’ books'] }))).toBe(false)
    expect(matchesFilters(book({ tags: ['poetry'] }), filters({ ...anyOf, excludedTags: ['kids’ books'] }))).toBe(true)
  })

  it('applies to search results too', () => {
    const baldwin = book({ title: 'Baldwin: A Love Story', tags: ['biography & memoir'] })
    expect(matchesFilters(baldwin, filters({ search: 'baldwin', excludedTags: ['biography & memoir'] }))).toBe(false)
  })
})

describe('cycleTag', () => {
  it('includes a tag that is off', () => {
    expect(cycleTag(filters({ tags: ['poetry'] }), 'fiction')).toEqual(filters({ tags: ['poetry', 'fiction'] }))
  })

  it('excludes a tag that is included', () => {
    expect(cycleTag(filters({ tags: ['poetry', 'fiction'] }), 'fiction')).toEqual(
      filters({ tags: ['poetry'], excludedTags: ['fiction'] }),
    )
  })

  it('turns off a tag that is excluded', () => {
    expect(cycleTag(filters({ excludedTags: ['fiction', 'poetry'] }), 'fiction')).toEqual(
      filters({ excludedTags: ['poetry'] }),
    )
  })

  it('leaves the other filters alone', () => {
    const before = filters({ years: [2024], tagMatch: 'any', statuses: ['read'], search: 'x' })

    expect(cycleTag(before, 'fiction')).toEqual({ ...before, tags: ['fiction'] })
  })
})

describe('status filter', () => {
  it.each<[BookStatus | null, boolean]>([
    [null, false],
    ['want_to_read', false],
    ['read', true],
    ['dismissed', false],
  ])('with only "read" selected, a %s book matches: %s', (status, expected) => {
    expect(matchesFilters(book({ status }), filters({ statuses: ['read'] }))).toBe(expected)
  })

  it('treats a book with no status as unmarked', () => {
    expect(matchesFilters(book({ status: null }), filters({ statuses: ['unmarked'] }))).toBe(true)
    expect(matchesFilters(book({ status: 'read' }), filters({ statuses: ['unmarked'] }))).toBe(false)
  })

  it('matches every status, including dismissed, when none is selected', () => {
    expect(matchesFilters(book({ status: 'dismissed' }), filters({ statuses: [] }))).toBe(true)
  })
})

describe('search', () => {
  const baldwin = book({ title: 'Baldwin: A Love Story', author: 'Nicholas Boggs', year: 2025 })

  it('matches the title or author regardless of case', () => {
    expect(matchesFilters(baldwin, filters({ search: 'BALDWIN' }))).toBe(true)
    expect(matchesFilters(baldwin, filters({ search: 'boggs' }))).toBe(true)
  })

  it('matches a partial word', () => {
    expect(matchesFilters(baldwin, filters({ search: 'bald' }))).toBe(true)
  })

  it('matches the reader’s note, ignoring case and accents', () => {
    const noted = book({ title: 'Baldwin: A Love Story', author: 'Nicholas Boggs', note: 'Mamá recommended it at BOOK CLUB' })

    expect(matchesFilters(noted, filters({ search: 'mama club' }))).toBe(true)
    expect(matchesFilters(noted, filters({ search: 'baldwin mama' }))).toBe(true)
    expect(matchesFilters(baldwin, filters({ search: 'mama' }))).toBe(false)
  })

  it('requires every word, across title and author', () => {
    expect(matchesFilters(baldwin, filters({ search: 'love boggs' }))).toBe(true)
    expect(matchesFilters(baldwin, filters({ search: 'love zebra' }))).toBe(false)
  })

  it('ignores accents in both the search and the book', () => {
    const hacienda = book({ title: 'The Hacienda', author: 'Isabel Cañas' })

    expect(matchesFilters(hacienda, filters({ search: 'canas' }))).toBe(true)
    expect(matchesFilters(book({ author: 'Isabel Canas' }), filters({ search: 'Cañas' }))).toBe(true)
  })

  it('treats a blank search as no search', () => {
    expect(matchesFilters(baldwin, filters({ search: '   ' }))).toBe(true)
  })

  it('looks across all years, ignoring the year selection', () => {
    expect(matchesFilters(baldwin, filters({ years: [2013], search: 'baldwin' }))).toBe(true)
  })

  it('still applies the tag and status filters', () => {
    expect(matchesFilters(book({ ...baldwin, status: 'dismissed' }), filters({ search: 'baldwin' }))).toBe(false)
    expect(matchesFilters(baldwin, filters({ tags: ['poetry'], search: 'baldwin' }))).toBe(false)
    expect(matchesFilters(baldwin, filters({ tags: ['poetry', 'fiction'], tagMatch: 'any', search: 'baldwin' }))).toBe(true)
  })
})

describe('toggleStatusFilter', () => {
  it('adds a status that is not selected', () => {
    expect(toggleStatusFilter(['unmarked', 'read'], 'dismissed')).toEqual(['unmarked', 'read', 'dismissed'])
  })

  it('removes a selected status', () => {
    expect(toggleStatusFilter(['unmarked', 'read'], 'read')).toEqual(['unmarked'])
  })

  it('keeps the last selected status, since an empty selection would show nothing useful', () => {
    expect(toggleStatusFilter(['read'], 'read')).toEqual(['read'])
  })

  it('treats an empty selection as every status', () => {
    expect(toggleStatusFilter([], 'dismissed')).toEqual(['unmarked', 'want_to_read', 'on_hold', 'read'])
  })

  it('keeps on hold between want to read and read', () => {
    expect(toggleStatusFilter(['unmarked', 'read'], 'on_hold')).toEqual(['unmarked', 'on_hold', 'read'])
  })
})

describe('isStatusIncluded', () => {
  it('is true for a selected status and false otherwise', () => {
    expect(isStatusIncluded(['read'], 'read')).toBe(true)
    expect(isStatusIncluded(['read'], 'unmarked')).toBe(false)
  })

  it('includes every status when none is selected', () => {
    expect(isStatusIncluded([], 'dismissed')).toBe(true)
  })
})

describe('filterBooks', () => {
  it('keeps matching books in their original order', () => {
    const books = [book({ title: 'C', year: 2024 }), book({ title: 'A', year: 2023 }), book({ title: 'B', year: 2024 })]

    expect(filterBooks(books, filters({ years: [2024] })).map((b) => b.title)).toEqual(['C', 'B'])
  })
})
