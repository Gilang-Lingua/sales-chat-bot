import { RefreshCw, ShoppingCart } from 'lucide-react'

export default function Header({ health, isCheckingHealth, onRefreshHealth }) {
  const isOnline = health.online

  return (
    <header className="navbar-fade sticky top-0 z-30">
      <div className="relative z-10 mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <ShoppingCart className="h-6 w-6 shrink-0 text-white" />
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight text-zinc-100 sm:text-lg">
              Chatbot Analisis Penjualan
            </h1>
            <p className="truncate text-xs text-zinc-400 sm:text-sm">
              Analisis toko e-commerce
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            title={health.detail}
            className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm font-medium"
          >
            <span
              className={`h-2 w-2 rounded-full ${isCheckingHealth
                  ? 'bg-zinc-400 animate-pulse'
                  : isOnline
                    ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.75)]'
                    : 'bg-zinc-600'
                }`}
            />
            <span className={isOnline ? 'text-white' : isCheckingHealth ? 'text-zinc-300' : 'text-zinc-500'}>
              {isCheckingHealth ? 'Memeriksa...' : isOnline ? 'Online' : 'Offline'}
            </span>
          </div>

          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={isCheckingHealth}
            aria-label="Refresh status koneksi backend"
            title="Refresh status backend"
            className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 hover:text-white disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isCheckingHealth ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
    </header>
  )
}
