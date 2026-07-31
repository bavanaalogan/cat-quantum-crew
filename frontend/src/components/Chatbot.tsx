import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { askChatbot } from '../api/client'

interface ChatMessage { role: 'user' | 'assistant'; content: string }

function pageName(path: string) {
  const equipmentMatch = path.match(/\/equipment\/([^/]+)/i)
  if (equipmentMatch) return `Equipment ${equipmentMatch[1].toUpperCase()}`
  const value = path.split('/').filter(Boolean).pop() ?? 'dashboard'
  return value.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function Chatbot() {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const currentPage = pageName(location.pathname)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const message = input.trim()
    if (!message || loading) return
    setInput('')
    setMessages((current) => [...current, { role: 'user', content: message }])
    setLoading(true)
    try {
      const response = await askChatbot(message, currentPage, location.pathname)
      setMessages((current) => [...current, { role: 'assistant', content: response.data.answer }])
    } catch (error: any) {
      const detail = error.response?.data?.detail ?? 'The assistant is unavailable right now.'
      setMessages((current) => [...current, { role: 'assistant', content: detail }])
    } finally {
      setLoading(false)
    }
  }

  return <div className="fixed bottom-5 right-5 z-50">
    {open && <section className="mb-3 flex h-[min(34rem,calc(100vh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-cat-grey-700 bg-cat-grey-950 shadow-2xl">
      <header className="flex items-center justify-between border-b border-cat-grey-800 bg-cat-black px-4 py-3"><div><p className="text-sm font-bold text-cat-grey-100">Fleet Assistant</p><p className="text-[11px] text-cat-grey-200/50">Context: {currentPage}</p></div><button onClick={() => setOpen(false)} className="text-cat-grey-200/60 hover:text-cat-grey-100" aria-label="Close chatbot">Close</button></header>
      <div className="flex-1 space-y-3 overflow-y-auto p-3">{messages.length === 0 && <div className="rounded-lg border border-cat-grey-800 bg-cat-black/40 p-3 text-sm text-cat-grey-200/70">Ask about the equipment, costs, rentals, or alerts visible in the database. I will prioritize this page: <strong className="text-cat-yellow">{currentPage}</strong>.</div>}{messages.map((message, index) => <div key={index} className={`rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${message.role === 'user' ? 'ml-6 bg-cat-yellow text-cat-black' : 'mr-3 bg-cat-grey-800 text-cat-grey-100'}`}>{message.content}</div>)}{loading && <div className="flex items-center gap-2 text-xs text-cat-grey-200/60"><span className="animate-pulse text-cat-yellow">...</span> Reading live fleet data...</div>}</div>
      <form onSubmit={submit} className="flex gap-2 border-t border-cat-grey-800 p-3"><input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask about this page..." className="min-w-0 flex-1 rounded-md border border-cat-grey-700 bg-cat-black px-3 py-2 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow" /><button disabled={loading || !input.trim()} className="rounded-md bg-cat-yellow px-3 text-xs font-bold text-cat-black disabled:opacity-40" aria-label="Send message">Send</button></form>
    </section>}
    <button onClick={() => setOpen((value) => !value)} className="ml-auto flex items-center gap-2 rounded-full bg-cat-yellow px-4 py-3 text-sm font-bold text-cat-black shadow-lg hover:bg-cat-yellow-dark" aria-label="Open fleet assistant">Assistant</button>
  </div>
}