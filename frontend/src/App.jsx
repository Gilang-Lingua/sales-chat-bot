import { useCallback, useEffect, useRef, useState } from 'react'
import Aurora from './components/Aurora'
import ChatInput from './components/ChatInput'
import ChatMessage from './components/ChatMessage'
import Header from './components/Header'
import {
  checkHealth,
  fetchKnowledgeFiles,
  removeKnowledgeFile,
  sendChatQuery,
  uploadKnowledgeFile,
} from './services/api'

const INITIAL_MESSAGE = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Halo! Saya asisten analisis penjualan toko. Saya bisa membantu melihat omzet, produk terlaris, stok, pelanggan, dan distribusi order. Pilih contoh pertanyaan di bawah atau tulis pertanyaanmu sendiri.',
  sql: null,
  data: null,
  source_type: null,
  sources: [],
}

const CHAT_REQUEST_TIMEOUT_MS = 150_000

export default function App() {
  const [messages, setMessages] = useState([INITIAL_MESSAGE])
  const [isLoading, setIsLoading] = useState(false)
  const [health, setHealth] = useState({
    online: false,
    detail: 'Memeriksa koneksi backend...',
  })
  const [isCheckingHealth, setIsCheckingHealth] = useState(true)
  const [knowledgeFiles, setKnowledgeFiles] = useState([])
  const [knowledgeError, setKnowledgeError] = useState('')
  const [uploadStatus, setUploadStatus] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [deletingFilename, setDeletingFilename] = useState('')
  const [chatMode, setChatMode] = useState('auto')
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const bottomRef = useRef(null)
  const abortRef = useRef(null)
  const activeBotIdRef = useRef(null)
  const dragDepthRef = useRef(0)

  const refreshHealth = useCallback(async () => {
    setIsCheckingHealth(true)
    const status = await checkHealth()
    setHealth(status)
    setIsCheckingHealth(false)
  }, [])

  useEffect(() => {
    refreshHealth()
  }, [refreshHealth])

  const refreshKnowledge = useCallback(async () => {
    try {
      const files = await fetchKnowledgeFiles()
      setKnowledgeFiles(files)
      setKnowledgeError('')
    } catch (error) {
      setKnowledgeError(
        error instanceof Error ? error.message : 'Gagal memuat daftar dokumen.'
      )
    }
  }, [])

  useEffect(() => {
    refreshKnowledge()
  }, [refreshKnowledge])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = useCallback(
    async (queryText, modeOverride) => {
      const trimmed = queryText.trim()
      if (!trimmed || isLoading) return

      const userMsgId = `user-${Date.now()}`
      const botMsgId = `bot-${Date.now() + 1}`
      activeBotIdRef.current = botMsgId

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      let timedOut = false
      const timeoutId = window.setTimeout(() => {
        timedOut = true
        controller.abort()
      }, CHAT_REQUEST_TIMEOUT_MS)

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: trimmed },
        { id: botMsgId, role: 'assistant', isLoading: true },
      ])
      setIsLoading(true)

      try {
        const res = await sendChatQuery(
          trimmed,
          controller.signal,
          modeOverride || chatMode
        )
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === botMsgId
              ? {
                  ...msg,
                  isLoading: false,
                  content: res.answer,
                  sql: res.sql,
                  data: res.data,
                  source_type: res.source_type,
                  sources: res.sources,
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
                    error: timedOut
                      ? 'Permintaan terlalu lama (lebih dari 150 detik). Coba lagi.'
                      : 'Permintaan dibatalkan.',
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
        window.clearTimeout(timeoutId)
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setIsLoading(false)
      }
    },
    [chatMode, isLoading]
  )

  const handleStop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  const handleUploadFiles = useCallback(async (files) => {
    const selectedFiles = Array.from(files)
    if (!selectedFiles.length) return

    setIsUploading(true)
    setUploadStatus('')
    try {
      const uploaded = []
      for (const file of selectedFiles) {
        const result = await uploadKnowledgeFile(file)
        uploaded.push(result)
      }
      await refreshKnowledge()
      setUploadStatus(
        `Tersimpan: ${uploaded
          .map(({ filename, chunk_count }) => `${filename} (${chunk_count} chunk)`)
          .join(', ')}`
      )
      return uploaded.map(({ filename }) => filename)
    } catch (error) {
      setUploadStatus(
        error instanceof Error ? error.message : 'Gagal mengunggah dokumen.'
      )
      await refreshKnowledge()
      throw error
    } finally {
      setIsUploading(false)
    }
  }, [refreshKnowledge])

  const handleDeleteKnowledgeFile = useCallback(async (filename) => {
    setDeletingFilename(filename)
    setUploadStatus('')
    try {
      await removeKnowledgeFile(filename)
      await refreshKnowledge()
      setUploadStatus(`Dokumen ${filename} dihapus dari knowledge base.`)
    } catch (error) {
      setUploadStatus(
        error instanceof Error ? error.message : 'Gagal menghapus dokumen.'
      )
    } finally {
      setDeletingFilename('')
    }
  }, [refreshKnowledge])

  const hasDraggedFiles = (event) =>
    Array.from(event.dataTransfer?.types || []).includes('Files')

  const handleDragEnter = (event) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    dragDepthRef.current += 1
    setIsDraggingFiles(true)
  }

  const handleDragOver = (event) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  const handleDragLeave = (event) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDraggingFiles(false)
  }

  const handleDrop = (event) => {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    dragDepthRef.current = 0
    setIsDraggingFiles(false)
    handleUploadFiles(event.dataTransfer.files).catch(() => {})
  }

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

      <main
        className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-5 sm:px-6"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isDraggingFiles && (
          <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border border-dashed border-violet-300/70 bg-violet-950/70 text-sm font-medium text-white backdrop-blur-md">
            Lepaskan file PDF, TXT, atau DOCX untuk dipelajari
          </div>
        )}
        <div className="flex flex-1 flex-col gap-4">
          {messages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} onRetry={handleSend} />
          ))}
          <div ref={bottomRef} />
        </div>
      </main>

      <ChatInput
        onSend={handleSend}
        onStop={handleStop}
        isLoading={isLoading}
        onUploadFiles={handleUploadFiles}
        isUploading={isUploading}
        knowledgeFiles={knowledgeFiles}
        knowledgeError={knowledgeError}
        uploadStatus={uploadStatus}
        deletingFilename={deletingFilename}
        onDeleteKnowledgeFile={handleDeleteKnowledgeFile}
        chatMode={chatMode}
        onChatModeChange={setChatMode}
      />
    </div>
  )
}
