import { useId, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import './SourceStack.css'

function isSafeHttpUrl(value) {
  return /^https?:\/\//i.test(value || '')
}

export default function SourceStack({
  sources = [],
  label = 'Sumber web',
  defaultOpen = false,
  defaultIndex = 0,
  iconSize = 30,
  overlap = 9,
  showExcerpt = true,
  newTab = true,
  surfaceColor = '#19191b',
  color = '#fafafa',
  duration = 340,
  width = 332,
  radius = 22,
  className = '',
  style,
}) {
  const [expanded, setExpanded] = useState(defaultOpen)
  const [active, setActive] = useState(defaultIndex)
  const panelId = useId()
  const reduceMotion = useReducedMotion()
  const count = sources.length
  const index = count ? Math.min(Math.max(active, 0), count - 1) : 0
  const source = sources[index]
  const sourceHref = source?.href || source?.url
  const canOpenSource = isSafeHttpUrl(sourceHref)
  const transitionDuration = reduceMotion ? 0 : Math.max(duration, 0) / 1000
  const transition = { duration: transitionDuration, ease: [0.22, 1, 0.36, 1] }

  const changeSource = (offset) => {
    if (count < 2) return
    setActive((current) => (current + offset + count) % count)
  }

  return (
    <section
      className={`source-stack ${className}`}
      style={{
        '--source-stack-surface': surfaceColor,
        '--source-stack-color': color,
        '--source-stack-radius': `${radius}px`,
        '--source-stack-width': `${width}px`,
        '--source-stack-overlap': `${overlap}px`,
        ...style,
      }}
      aria-label={label}
    >
      {count === 0 ? (
        <div className="source-stack__empty">{label}: sumber web tidak tersedia.</div>
      ) : (
        <>
          <button
            type="button"
            className="source-stack__trigger"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((open) => !open)}
          >
            <span className="source-stack__marks" aria-hidden="true">
              {sources.slice(0, 3).map((item, markIndex) => (
                <span
                  key={`${item.href || item.url || item.title}-${markIndex}`}
                  className="source-stack__mark"
                  style={{
                    width: iconSize,
                    height: iconSize,
                    marginLeft: markIndex ? -overlap : 0,
                    backgroundColor: item.color || '#52525b',
                    zIndex: 3 - markIndex,
                  }}
                >
                  {item.publisher?.slice(0, 1)?.toUpperCase() || 'W'}
                </span>
              ))}
            </span>
            <span className="source-stack__label">
              {label} <span>({count})</span>
            </span>
            <ChevronDown
              className={`source-stack__chevron ${expanded ? 'is-open' : ''}`}
              size={15}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence initial={false}>
            {expanded && source && (
              <motion.div
                id={panelId}
                className="source-stack__panel"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={transition}
              >
                <div className="source-stack__card">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={index}
                      className="source-stack__details"
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={transition}
                    >
                      <p className="source-stack__publisher">{source.publisher || 'Sumber web'}</p>
                      <p className="source-stack__title">{source.title || sourceHref}</p>
                      {showExcerpt && source.excerpt && (
                        <p className="source-stack__excerpt">{source.excerpt}</p>
                      )}
                      {canOpenSource && (
                        <a
                          className="source-stack__link"
                          href={sourceHref}
                          target={newTab ? '_blank' : undefined}
                          rel={newTab ? 'noreferrer' : undefined}
                        >
                          Buka sumber
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {count > 1 && (
                    <div className="source-stack__controls">
                      <button
                        type="button"
                        aria-label="Sumber sebelumnya"
                        onClick={() => changeSource(-1)}
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span>{index + 1} / {count}</span>
                      <button
                        type="button"
                        aria-label="Sumber berikutnya"
                        onClick={() => changeSource(1)}
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </section>
  )
}
