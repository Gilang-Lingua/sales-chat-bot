import { useMemo, useState } from 'react'
import { BarChart3, Table2 } from 'lucide-react'
import ActivityRibbon from './ActivityRibbon'

const LABEL_MAP = {
  rate_date: 'Tanggal',
  base_currency: 'Basis',
  target_currency: 'Mata Uang',
  rate: 'Kurs',
}

const idFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 4,
})

function formatColumnLabel(key) {
  if (LABEL_MAP[key]) return LABEL_MAP[key]
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatCellValue(value) {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'number') return idFormatter.format(value)
  return String(value)
}

function isDateColumn(key, rows) {
  if (/date|tanggal|bulan|month|tahun|year/i.test(key)) return true
  const sample = rows.find((r) => r[key] != null)?.[key]
  return typeof sample === 'string' && /^\d{4}-\d{2}-\d{2}/.test(sample)
}

function prepareTimeSeries(rows) {
  if (!rows || rows.length <= 1) return null
  const keys = Object.keys(rows[0])
  const dateKey = keys.find((k) => isDateColumn(k, rows))
  if (!dateKey) return null

  const numericKeys = keys.filter(
    (k) =>
      k !== dateKey &&
      !/^(tahun|year|bulan|month)$/i.test(k) &&
      rows.some((r) => typeof r[k] === 'number' && Number.isFinite(r[k]))
  )
  if (numericKeys.length === 0) return null

  if (keys.includes('target_currency') && keys.includes('rate')) {
    const currencies = [...new Set(rows.map((r) => r.target_currency).filter(Boolean))]
    if (currencies.length > 1 && currencies.length <= 5) {
      const byDate = new Map()
      for (const row of rows) {
        const d = row[dateKey]
        if (!byDate.has(d)) byDate.set(d, { [dateKey]: d })
        byDate.get(d)[row.target_currency] = row.rate
      }
      const chartData = [...byDate.values()].sort((a, b) =>
        String(a[dateKey]).localeCompare(String(b[dateKey]))
      )
      return { dateKey, seriesKeys: currencies, chartData, singleCurrency: null }
    }
    return {
      dateKey,
      seriesKeys: ['rate'],
      chartData: [...rows].sort((a, b) => String(a[dateKey]).localeCompare(String(b[dateKey]))),
      singleCurrency: currencies[0] || null,
    }
  }

  const chartData = [...rows].sort((a, b) =>
    String(a[dateKey]).localeCompare(String(b[dateKey]))
  )
  return { dateKey, seriesKeys: numericKeys.slice(0, 5), chartData, singleCurrency: null }
}

function KpiView({ row }) {
  const entries = Object.entries(row)
  return (
    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {entries.map(([key, value]) => {
        const isNumeric = typeof value === 'number'
        return (
          <div
            key={key}
            className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5"
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              {formatColumnLabel(key)}
            </div>
            <div
              className={`mt-1 font-semibold tracking-tight ${
                isNumeric ? 'text-xl text-white' : 'text-base text-zinc-200'
              }`}
            >
              {formatCellValue(value)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function DataTable({ rows }) {
  const columns = Object.keys(rows[0])
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-black/30">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-white/10 bg-white/[0.04] text-zinc-300">
            {columns.map((col) => (
              <th key={col} className="whitespace-nowrap px-3 py-2 font-medium">
                {formatColumnLabel(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {rows.map((row, idx) => (
            <tr key={idx} className="hover:bg-white/[0.03]">
              {columns.map((col) => (
                <td
                  key={col}
                  className={`whitespace-nowrap px-3 py-2 ${
                    typeof row[col] === 'number'
                      ? 'font-mono text-white'
                      : 'text-zinc-300'
                  }`}
                >
                  {formatCellValue(row[col])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function DataVisualizer({ data }) {
  const timeSeries = useMemo(() => prepareTimeSeries(data), [data])
  const [viewMode, setViewMode] = useState('chart')
  const [selectedSeries, setSelectedSeries] = useState(0)

  const activeKey = timeSeries
    ? timeSeries.seriesKeys[Math.min(selectedSeries, timeSeries.seriesKeys.length - 1)]
    : null

  const ribbonData = useMemo(() => {
    if (!timeSeries || !activeKey) return []
    return timeSeries.chartData
      .filter((row) => typeof row[activeKey] === 'number' && Number.isFinite(row[activeKey]))
      .map((row) => ({
        label: String(row[timeSeries.dateKey]),
        value: row[activeKey],
      }))
  }, [timeSeries, activeKey])

  if (!data || data.length === 0) return null

  if (data.length === 1) {
    return <KpiView row={data[0]} />
  }

  const showChart = Boolean(timeSeries) && ribbonData.length > 1 && viewMode === 'chart'
  const displayUnit = timeSeries?.singleCurrency || (activeKey && activeKey !== 'rate' ? activeKey : 'per 1 USD')
  const displayLabel = timeSeries?.singleCurrency
    ? `Kurs USD/${timeSeries.singleCurrency}`
    : activeKey && activeKey !== 'rate'
      ? `Kurs USD/${activeKey}`
      : 'Pergerakan Kurs'

  return (
    <div className="mt-3">
      {timeSeries && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-400">
            Menampilkan {data.length} baris data
          </span>
          <div className="inline-flex rounded-lg border border-white/10 bg-black/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('chart')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                viewMode === 'chart'
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="h-3 w-3" />
              Grafik
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Table2 className="h-3 w-3" />
              Tabel
            </button>
          </div>
        </div>
      )}

      {showChart ? (
        <div className="mt-2.5">
          {timeSeries.seriesKeys.length > 1 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {timeSeries.seriesKeys.map((key, idx) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedSeries(idx)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    idx === selectedSeries
                      ? 'bg-white text-black'
                      : 'border border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  {formatColumnLabel(key)}
                </button>
              ))}
            </div>
          )}

          <ActivityRibbon
            label={displayLabel}
            unit={displayUnit}
            data={ribbonData}
            formatValue={idFormatter.format}
            color="#ffffff"
            width={560}
            height={120}
            className="border border-white/10"
          />
        </div>
      ) : (
        <DataTable rows={data} />
      )}
    </div>
  )
}
