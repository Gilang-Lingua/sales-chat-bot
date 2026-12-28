import { useCallback, useEffect, useRef, useState } from 'react'
import Aurora from './components/Aurora'
import ChatInput from './components/ChatInput'
import ChatMessage from './components/ChatMessage'
import Header from './components/Header'
import { checkHealth, sendChatQuery } from './services/api'

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Halo! Saya asisten Dollar Exchange Rates (2004–2022). Silakan ajukan pertanyaan tentang nilai tukar USD terhadap 38 mata uang dunia (seperti IDR, EUR, JPY, SGD, MYR), atau pilih salah satu Quick Filter di bawah.',
  sql: null,
  data: null,
}

export default function App() {
  const [messages, setMessages] = useState([INITIAL_MESSAGE])
  const [isLoading, setIsLoading] = useState(false)
  const [health, setHealth] = useState({
    online: false,
    detail: 'Memeriksa koneksi backend...',
  })
  const [isCheckingHealth, setIsCheckingHealth] = useState(true)
  const bottomRef = useRef(null)
  const abortRef = useRef(null)
  const activeBotIdRef = useRef(null)

  const refreshHealth = useCallback(async () => {
    setIsCheckingHealth(true)
    const status = await checkHealth()
    setHealth(status)
    setIsCheckingHealth(false)
  }, [])

  useEffect(() => {
    refreshHealth()
  }, [refreshHealth])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = useCallback(
    async (queryText) => {
      const trimmed = queryText.trim()
      if (!trimmed || isLoading) return

      const userMsgId = `user-${Date.now()}`
      const botMsgId = `bot-${Date.now() + 1}`
      activeBotIdRef.current = botMsgId

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: trimmed },
        { id: botMsgId, role: 'assistant', isLoading: true },
      ])
      setIsLoading(true)

      try {
        const res = await sendChatQuery(trimmed, controller.signal)
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === botMsgId
              ? {
                  ...msg,
                  isLoading: false,
                  content: res.answer,
                  sql: res.sql,
                  data: res.data,
                }
              : msg
          )
        )
      } catch (err) {
        if (err?.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === botMsgId
                ? {
                    ...msg,
                    isLoading: false,
                    error: 'Permintaan dibatalkan.',
                    retryQuery: trimmed,
                  }
                : msg
            )
          )
          return
        }

        const messageText =
          err instanceof Error && err.message
            ? err.message
            : 'Gagal terhubung ke server backend. Pastikan FastAPI berjalan di port 8000.'

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === botMsgId
              ? {
                  ...msg,
                  isLoading: false,
                  error: messageText,
                  retryQuery: trimmed,
                }
              : msg
          )
        )
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setIsLoading(false)
      }
    },
    [isLoading]
  )

  const handleStop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#050507] text-zinc-100">
      {/* Subtle monochrome ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-white/[0.03] blur-[120px]" />
      </div>

      <div className="aurora-scene">
        <Aurora
          colorStops={['#5227FF', '#7cff67', '#5227FF']}
          amplitude={0.65}
          blend={0.93}
          height={0.24}
          speed={0.65}
          glow={0.6}
          opacity={0.75}
        />
      </div>

      <Header
        health={health}
        isCheckingHealth={isCheckingHealth}
        onRefreshHealth={refreshHealth}
      />

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-5 sm:px-6">
        <div className="flex flex-1 flex-col gap-4">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} onRetry={handleSend} />
          ))}
          <div ref={bottomRef} />
        </div>
      </main>

      <ChatInput onSend={handleSend} onStop={handleStop} isLoading={isLoading} />
    </div>
  )
}
