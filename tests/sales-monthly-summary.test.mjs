import assert from 'node:assert/strict'
import test from 'node:test'

import {
  calculateMonthlyQuoteSales,
  quoteDateForList,
  quoteMonthForList,
  quoteYearsForSales,
  salesForQuotePeriod,
  sortSalesForList,
} from '../lib/sales-monthly-summary.mjs'

const sale = (quoteDate, price, qty = 1, status = 'inProgress') => ({
  quoteDate,
  status,
  items: [{ price, qty, cost: 0, wholesalePrice: price, vatIncluded: true }],
  shippingCost: 0,
})

test('quote date helpers favor quoteDate and retain legacy sale date fallback', () => {
  assert.equal(quoteDateForList({ quoteDate: '2026-02-11', saleDate: '2026-02-01' }), '2026-02-11')
  assert.equal(quoteDateForList({ saleDate: '2025-12-31' }), '2025-12-31')
  assert.equal(quoteMonthForList({ quoteDate: '2026-02-11' }), '2026-02')
  assert.equal(quoteMonthForList({ quoteDate: 'not-a-date' }), '')
})

test('monthly quote sales use quote date and include only in-progress or completed sales', () => {
  const sales = [
    sale('2026-01-03', 1000),
    sale('2026-01-28', 2000, 1, 'completed'),
    sale('2026-01-30', 9000, 1, 'pending'),
    sale('2026-02-05', 500, 2, 'completed'),
    sale('2026-02-07', 7000, 1, 'blocked'),
    sale('2025-01-03', 9000),
    sale('2026-03-03', '', 1),
  ]

  const monthly = calculateMonthlyQuoteSales(sales, '2026')
  assert.equal(monthly.length, 12)
  assert.deepEqual(monthly[0], { month: '01', label: '1월', totalGross: 3000, totalCost: 0, totalProfit: 2727, totalProfitRate: 0.909 })
  assert.deepEqual(monthly[1], { month: '02', label: '2월', totalGross: 1000, totalCost: 0, totalProfit: 909, totalProfitRate: 0.909 })
  assert.deepEqual(monthly[2], { month: '03', label: '3월', totalGross: 0, totalCost: 0, totalProfit: null, totalProfitRate: null })
  assert.equal(monthly[11].totalGross, 0)
})

test('available quote years include records and the supplied current year', () => {
  const years = quoteYearsForSales([
    sale('2025-12-31', 1),
    sale('2027-01-01', 1, 1, 'pending'),
    sale('bad-date', 1),
  ], '2026')

  assert.deepEqual(years, ['2027', '2026', '2025'])
})

test('quote period list limits records to the selected year and optional month', () => {
  const january = sale('2026-01-02', 100)
  const october = sale('2026-10-20', 200)
  const priorYear = sale('2025-10-20', 300)
  const legacyDate = { ...sale('', 400), saleDate: '2026-10-30' }

  assert.deepEqual(salesForQuotePeriod([january, october, priorYear, legacyDate], '2026', '10'), [october, legacyDate])
  assert.deepEqual(salesForQuotePeriod([january, october, priorYear], '2026'), [january, october])
  assert.deepEqual(salesForQuotePeriod([january], '2026', '13'), [])
})

test('sales list puts pending sales first, blocked sales last, and then uses the newest quote date', () => {
  const sales = [
    { ...sale('2026-11-08', 100, 1, 'completed'), id: 'completed' },
    { ...sale('2026-11-03', 100, 1, 'pending'), id: 'pending-old' },
    { ...sale('2026-11-10', 100, 1, 'inProgress'), id: 'in-progress' },
    { ...sale('2026-11-12', 100, 1, 'pending'), id: 'pending-new' },
    { ...sale('2026-11-11', 100), id: 'legacy-pending', status: undefined },
    { ...sale('2026-11-13', 100, 1, 'blocked'), id: 'blocked' },
  ]

  assert.deepEqual(sortSalesForList(sales).map((sale) => sale.id), [
    'pending-new',
    'legacy-pending',
    'pending-old',
    'in-progress',
    'completed',
    'blocked',
  ])
  assert.deepEqual(sales.map((sale) => sale.id), ['completed', 'pending-old', 'in-progress', 'pending-new', 'legacy-pending', 'blocked'])
})
