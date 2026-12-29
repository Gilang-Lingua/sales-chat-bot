import { useEffect, useState } from 'react'
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  RotateCcw,
  User,
} from 'lucide-react'
import DataVisualizer from './DataVisualizer'
import SourceStack from './SourceStack'
import ThoughtLine from './ThoughtLine'

const THINKING_STEPS = [
  'Memahami pertanyaan',
  'Memilih sumber data yang sesuai',
  'Mengambil data atau konteks',
  'Menyusun ringkasan jawaban',
]

function renderFormattedText(text) {
  if (!text) return null
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-zinc-100"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

export default function ChatMessage({ message, onRetry }) {
  const [showSql, setShowSql] = useState(false)
  const [copied, setCopied] = useState(false)
  const [stepCount, setStepCount] = useState(1)
  const isUser = message.role === 'user'
  const showThoughtLine = !isUser && message.id !== 'welcome' && !message.error

  useEffect(() => {
    if (!message.isLoading) {
      setStepCount(THINKING_STEPS.length)
      return undefined
    }
    setStepCount(1)
    const timers = [
      setTimeout(() => setStepCount(2), 650),
      setTimeout(() => setStepCount(3), 1400),
      setTimeout(() => setStepCount(4), 2200),
    ]
    return () => timers.forEach(clearTimeout)
  }, [message.isLoading])

  const handleCopySql = async () => {
    if (!message.sql) return
    try {
      await navigator.clipboard.writeText(message.sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard unavailable
    }
  }

  if (isUser) {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-sm border border-white/15 bg-white/[0.1] px-4 py-2.5 text-sm leading-relaxed text-white shadow-lg backdrop-blur-md">
          {message.content}
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-zinc-300">
          <User className="h-4 w-4" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white">
        <Bot className="h-4 w-4" />
      </div>

      <div className="min-w-0 flex-1 sm:max-w-[88%]">
        <div className="glass-card rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-zinc-100">
          {showThoughtLine && (
            <div className={message.isLoading ? 'py-0.5' : 'mb-2.5 border-b border-white/[0.07] pb-2'}>
              <ThoughtLine
                working={Boolean(message.isLoading)}
                steps={THINKING_STEPS.slice(0, stepCount)}
                label="Memproses pertanyaan…"
                doneLabel="Diproses dalam"
                glyph="sparkle"
                color="#e4e4e7"
                glyphColor="#ffffff"
                fontSize={13}
                collapsible
                collapseOnSettle
                showTimer
              />
            </div>
          )}

          {message.isLoading ? null : message.error ? (
            <div className="space-y-2.5">
              <p className="text-zinc-300">{message.error}</p>
              {onRetry && message.retryQuery && (
                <button
                  type="button"
                  onClick={() => onRetry(message.retryQuery)}
                  className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-white" />
                  Coba lagi
                </button>
              )}
            </div>
          ) : (
            <>
              {message.source_type && (
                <div className="mb-2">
                  <span className="glass-pill inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-zinc-300">
                    {{
                      sql: 'Database SQL',
                      knowledge: 'Knowledge Base',
                      web: 'Web Search',
                    }[message.source_type] || message.source_type}
                  </span>
                </div>
              )}

              <div className="whitespace-pre-wrap text-zinc-100">
                {renderFormattedText(message.content)}
              </div>

              <DataVisualizer data={message.data} />

              {message.source_type === 'web' && (
                <div className="mt-3">
                  <SourceStack
                    label="Sumber web"
                    sources={message.sources || []}
                    defaultOpen={false}
                    defaultIndex={0}
                    iconSize={30}
                    overlap={9}
                    showExcerpt
                    newTab
                    surfaceColor="#19191b"
                    color="#fafafa"
                    duration={340}
                    width={420}
                    radius={18}
                  />
                </div>
              )}

              {message.source_type === 'knowledge' && message.sources?.length > 0 && (
                <div className="mt-3 border-t border-white/[0.07] pt-2.5">
                  <p className="mb-1.5 text-[11px] font-medium text-zinc-400">
                    Referensi
                  </p>
                  <ul className="space-y-1">
                    {message.sources.map((source, index) => (
                      <li
                        key={`${source.filename || source.title || 'source'}-${index}`}
                        className="break-all text-xs text-zinc-300"
                      >
                        {source.filename || source.title}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {message.sql && (
                <div className="mt-3 border-t border-white/[0.07] pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowSql((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-white cursor-pointer"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    <span>{showSql ? 'Sembunyikan Query SQL' : 'Lihat Query SQL'}</span>
                    {showSql ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {showSql && (
                    <div className="relative mt-2 rounded-xl border border-white/10 bg-black/50 p-3">
                      <button
                        type="button"
                        onClick={handleCopySql}
                        title="Salin SQL"
                        className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[10px] text-zinc-300 hover:bg-white/10 cursor-pointer"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3 w-3 text-white" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Salin
                          </>
                        )}
                      </button>
                      <pre className="overflow-x-auto pr-16 font-mono text-xs leading-relaxed text-zinc-200">
                        <code>{message.sql}</code>
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
