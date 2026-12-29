import { Sparkles } from 'lucide-react'

const QUICK_FILTERS = [
  '5 produk paling laris',
  'Total omzet per bulan',
  'Top 5 pelanggan dengan belanja terbesar',
  'Produk dengan stok menipis',
  'Distribusi order per kota/provinsi',
]

export default function QuickFilterChips({ onSelect, disabled }) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-zinc-500 pr-1">
        <Sparkles className="h-3 w-3 text-zinc-400" />
        Cepat:
      </span>
      {QUICK_FILTERS.map((label) => (
        <button
          key={label}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(label)}
          className="glass-pill shrink-0 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-200 disabled:opacity-40 cursor-pointer"
        >
          {label}
        </button>
      ))}
    </div>
  )
}
