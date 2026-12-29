const apiHost =
  window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname
const API_BASE_URL = (import.meta.env.VITE_API_URL || `http://${apiHost}:8000`).replace(/\/$/, '')

async function parseErrorMessage(response) {
  try {
    const payload = await response.json()
    if (payload?.detail) {
      return typeof payload.detail === 'string'
        ? payload.detail
        : JSON.stringify(payload.detail)
    }
    if (payload?.message) return payload.message
  } catch {
    // Ignore JSON parse errors
  }
  return `Server mengembalikan status ${response.status}`
}

/**
 * Check FastAPI & PostgreSQL health via GET /api/health.
 */
export async function checkHealth() {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 8000)

  try {
    const response = await fetch(`${API_BASE_URL}/api/health`, {
      method: 'GET',
      signal: controller.signal,
    })

    if (!response.ok) {
      const msg = await parseErrorMessage(response)
      return { online: false, detail: msg }
    }

    const data = await response.json()
    return {
      online: data?.status === 'ok',
      database: data?.database || 'connected',
      detail: 'Terhubung ke FastAPI & PostgreSQL',
    }
  } catch (err) {
    const detail =
      err?.name === 'AbortError'
        ? 'Koneksi ke backend timeout.'
        : 'Backend tidak dapat dijangkau. Pastikan server FastAPI berjalan.'
    return { online: false, detail }
  } finally {
    clearTimeout(timeoutId)
  }
}

/**
 * Send natural-language query to POST /api/chat.
 */
export async function sendChatQuery(query, signal, mode = 'auto') {
  const response = await fetch(`${API_BASE_URL}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, mode }),
    signal,
  })

  if (!response.ok) {
    const msg = await parseErrorMessage(response)
    throw new Error(msg)
  }

  return response.json()
}

export async function fetchKnowledgeFiles() {
  const response = await fetch(`${API_BASE_URL}/api/knowledge`)
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
  return response.json()
}

export async function uploadKnowledgeFile(file) {
  const formData = new FormData()
  formData.append('file', file)
  const response = await fetch(`${API_BASE_URL}/api/knowledge/upload`, {
    method: 'POST',
    body: formData,
  })
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
  return response.json()
}

export async function removeKnowledgeFile(filename) {
  const response = await fetch(
    `${API_BASE_URL}/api/knowledge/${encodeURIComponent(filename)}`,
    { method: 'DELETE' }
  )
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }
  return response.json()
}

export { API_BASE_URL }
