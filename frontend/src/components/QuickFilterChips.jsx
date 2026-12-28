import { Sparkles } from 'lucide-react'

const QUICK_FILTERS = [
  'Rata-rata USD/IDR 2020',
  'Kurs USD/IDR tertinggi 2022',
  'Bandingkan USD/JPY 2020 vs 2022',
  'Tren USD/IDR 10 hari terakhir',
  '5 mata uang terlemah terhadap USD',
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
