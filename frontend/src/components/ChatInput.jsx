import { useEffect, useRef, useState } from 'react'
import {
  Attachment01Icon,
  ChartLineData01Icon,
  Globe02Icon,
} from '@hugeicons/core-free-icons'
import { LoaderCircle, Trash2 } from 'lucide-react'
import BorderGlow from './BorderGlow'
import PromptBar from './PromptBar'
import QuickFilterChips from './QuickFilterChips'

const CHAT_SOURCES = [
  {
    key: 'files',
    name: 'Upload dokumen',
    description: 'Tambahkan PDF, TXT, atau DOCX ke knowledge base',
    icon: Attachment01Icon,
    attach: true,
  },
  {
    key: 'pelanggan',
    name: 'pelanggan',
    description: 'Profil pelanggan, kota, dan provinsi',
    icon: ChartLineData01Icon,
  },
  {
    key: 'produk',
    name: 'produk',
    description: 'Nama, kategori, harga, dan stok produk',
    icon: Globe02Icon,
  },
  {
    key: 'orders',
    name: 'orders',
    description: 'Tanggal, status, pelanggan, dan total order',
    icon: ChartLineData01Icon,
  },
  {
    key: 'detil_order',
    name: 'detil_order',
    description: 'Produk, jumlah, dan subtotal per order',
    icon: Globe02Icon,
  },
]

const CHAT_COMMANDS = [
  { key: 'omzet', name: 'Total omzet', description: 'Ringkas nilai order berdasarkan tanggal' },
  { key: 'terlaris', name: 'Produk terlaris', description: 'Urutkan produk berdasarkan jumlah terjual' },
  { key: 'pelanggan', name: 'Pelanggan terbesar', description: 'Cari pelanggan dengan total belanja tertinggi' },
  { key: 'stok', name: 'Stok menipis', description: 'Cari produk dengan jumlah stok terendah' },
]

const CHAT_MODELS = [
  { key: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: 'Text-to-SQL' },
]

const CHAT_MODES = [
  { key: 'auto', name: 'Otomatis' },
  { key: 'sql', name: 'Database SQL' },
  { key: 'knowledge', name: 'Knowledge Base' },
  { key: 'web', name: 'Web Search' },
]

export default function ChatInput({
  onSend,
  onStop,
  isLoading,
  onUploadFiles,
  isUploading,
  knowledgeFiles,
  knowledgeError,
  uploadStatus,
  deletingFilename,
  onDeleteKnowledgeFile,
  chatMode,
  onChatModeChange,
}) {
  const [keyboardOffset, setKeyboardOffset] = useState(0)
  const fileInputRef = useRef(null)
  const pendingAttachResolveRef = useRef(null)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return undefined

    const updateKeyboardOffset = () => {
      const isTouchDevice = window.matchMedia('(pointer: coarse)').matches
      const hasFocusedInput = document.activeElement?.matches('input, textarea, [contenteditable="true"]')
      const offset = window.innerHeight - viewport.height - viewport.offsetTop
      const nextOffset = isTouchDevice && hasFocusedInput && offset > 100 ? Math.round(offset) : 0
      setKeyboardOffset((current) => (current === nextOffset ? current : nextOffset))
    }

    viewport.addEventListener('resize', updateKeyboardOffset)
    viewport.addEventListener('scroll', updateKeyboardOffset)
    window.addEventListener('resize', updateKeyboardOffset)
    document.addEventListener('focusin', updateKeyboardOffset)
    document.addEventListener('focusout', updateKeyboardOffset)
    updateKeyboardOffset()

    return () => {
      viewport.removeEventListener('resize', updateKeyboardOffset)
      viewport.removeEventListener('scroll', updateKeyboardOffset)
      window.removeEventListener('resize', updateKeyboardOffset)
      document.removeEventListener('focusin', updateKeyboardOffset)
      document.removeEventListener('focusout', updateKeyboardOffset)
    }
  }, [])

  const handleFileSelection = async (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    const resolveAttachment = pendingAttachResolveRef.current
    pendingAttachResolveRef.current = null

    if (!files.length) {
      resolveAttachment?.(null)
      return
    }

    try {
      const uploadedNames = await onUploadFiles(files)
      resolveAttachment?.(uploadedNames)
    } catch {
      resolveAttachment?.(null)
    }
  }

  const handleAttachFromPrompt = () =>
    new Promise((resolve) => {
      pendingAttachResolveRef.current = resolve
      fileInputRef.current?.click()
    })

  const handleFilePickerCancel = () => {
    pendingAttachResolveRef.current?.(null)
    pendingAttachResolveRef.current = null
  }

  return (
    <div
      className="chat-input-fade sticky bottom-0 z-30 bg-transparent"
      style={keyboardOffset ? { transform: `translateY(-${keyboardOffset}px)` } : undefined}
    >
      <div className="relative z-10 mx-auto max-w-4xl px-4 pb-4 pt-2 sm:px-6">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.docx,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          multiple
          className="sr-only"
          onChange={handleFileSelection}
          onCancel={handleFilePickerCancel}
        />

        {(knowledgeError || uploadStatus) && (
          <p
            role="status"
            aria-live="polite"
            className={`mb-2 text-xs ${knowledgeError ? 'text-amber-300' : 'text-zinc-300'}`}
          >
            {knowledgeError || uploadStatus}
          </p>
        )}

        {knowledgeFiles.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-zinc-500">Dokumen aktif:</span>
            {knowledgeFiles.map((file) => (
              <span
                key={file.filename}
                className="glass-pill inline-flex max-w-full items-center gap-1 rounded-full py-1 pl-2.5 pr-1 text-[11px] text-zinc-300"
              >
                <span className="max-w-48 truncate">{file.filename}</span>
                <span className="text-zinc-500">{file.chunk_count}</span>
                <button
                  type="button"
                  onClick={() => onDeleteKnowledgeFile(file.filename)}
                  disabled={deletingFilename === file.filename}
                  aria-label={`Hapus ${file.filename} dari knowledge base`}
                  title={`Hapus ${file.filename}`}
                  className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  {deletingFilename === file.filename ? (
                    <LoaderCircle className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                </button>
              </span>
            ))}
          </div>
        )}

        <QuickFilterChips onSelect={onSend} disabled={isLoading} />

        <div className="mt-1.5 flex justify-center">
          <BorderGlow
            className="chat-input-glow"
            edgeSensitivity={30}
            glowColor="40 80 80"
            backgroundColor="#120F17"
            borderRadius={36}
            glowRadius={78}
            glowIntensity={3}
            coneSpread={25}
            animated
            colors={['#c084fc', '#f472b6', '#38bdf8']}
          >
            <PromptBar
              placeholder="Tanyakan analisis penjualan (mis. 5 produk paling laris)..."
              sources={CHAT_SOURCES}
              commands={CHAT_COMMANDS}
              models={CHAT_MODELS}
              defaultModel="gemini-2.5-flash"
              modes={CHAT_MODES}
              defaultMode={chatMode}
              onModeChange={onChatModeChange}
              attachDisabled={isUploading}
              efforts={[]}
              busy={isLoading}
              onSend={(text, metadata) => {
                const attachedDocuments = metadata?.attachments || []
                if (!attachedDocuments.length) {
                  onSend(text)
                  return
                }
                const question = text || 'Ringkas dokumen yang ditambahkan.'
                onChatModeChange('knowledge')
                onSend(
                  `${question}\nDokumen knowledge base: ${attachedDocuments.join(', ')}`,
                  'knowledge'
                )
              }}
              onAttach={handleAttachFromPrompt}
              onStop={onStop}
              background="#120F17"
              color="#fafafa"
              menuBackground="#141417"
              sparkColor="#ffffff"
              width={896}
              radius={36}
              maxRows={4}
              className="chat-prompt-bar"
            />
          </BorderGlow>
        </div>
      </div>
    </div>
  )
}
