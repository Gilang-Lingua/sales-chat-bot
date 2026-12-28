import { useEffect, useState } from 'react'
import { ChartLineData01Icon, Globe02Icon } from '@hugeicons/core-free-icons'
import BorderGlow from './BorderGlow'
import PromptBar from './PromptBar'
import QuickFilterChips from './QuickFilterChips'

const CHAT_SOURCES = [
  {
    key: 'exchange_rates',
    name: 'exchange_rates',
    description: 'Kurs USD 2004–2022 (38 mata uang)',
    icon: ChartLineData01Icon,
  },
  {
    key: 'currencies',
    name: 'IDR, EUR, JPY, SGD, MYR',
    description: 'Contoh kode mata uang populer',
    icon: Globe02Icon,
  },
]

const CHAT_COMMANDS = [
  { key: 'rata-rata', name: 'Rata-rata USD/IDR', description: 'Hitung kurs rata-rata tahunan' },
  { key: 'tertinggi', name: 'Kurs USD/IDR tertinggi', description: 'Cari nilai tukar maksimum' },
  { key: 'bandingkan', name: 'Bandingkan USD/JPY', description: 'Komparasi antar tahun' },
  { key: 'tren', name: 'Tren USD/IDR', description: 'Lihat pergerakan deret waktu' },
]

const CHAT_MODELS = [
  { key: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', tag: 'Text-to-SQL' },
]

export default function ChatInput({ onSend, onStop, isLoading }) {
  const [keyboardOffset, setKeyboardOffset] = useState(0)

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

  return (
    <div
      className="chat-input-fade sticky bottom-0 z-30 bg-transparent"
      style={keyboardOffset ? { transform: `translateY(-${keyboardOffset}px)` } : undefined}
    >
      <div className="relative z-10 mx-auto max-w-4xl px-4 pb-4 pt-2 sm:px-6">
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
              placeholder="Tanyakan kurs USD (mis. Rata-rata USD/IDR tahun 2022)..."
              sources={CHAT_SOURCES}
              commands={CHAT_COMMANDS}
              models={CHAT_MODELS}
              defaultModel="gemini-2.5-flash"
              efforts={[]}
              busy={isLoading}
              onSend={(text) => onSend(text)}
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
