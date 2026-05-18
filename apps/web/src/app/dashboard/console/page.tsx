"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { useSearchParams } from "next/navigation"
import { Terminal, Send, Trash2, Download, Pause, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAuthStore } from "@/stores/auth"

interface ConsoleLine {
  id: string
  timestamp: Date
  content: string
  type: 'info' | 'warn' | 'error' | 'command' | 'system'
}

export default function ConsolePage() {
  const searchParams = useSearchParams()
  const serverId = searchParams.get('serverId')
  const { token } = useAuthStore()
  
  const [lines, setLines] = useState<ConsoleLine[]>([])
  const [command, setCommand] = useState("")
  const [isConnected, setIsConnected] = useState(false)
  const [autoScroll, setAutoScroll] = useState(true)
  const [commandHistory, setCommandHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  
  const wsRef = useRef<WebSocket | null>(null)
  const consoleEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    if (autoScroll && consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [lines, autoScroll])

  // Connect WebSocket
  useEffect(() => {
    if (!serverId || !token) return

    const wsUrl = `ws://localhost:3001/ws/console/${serverId}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      console.log('WebSocket connected')
      setIsConnected(true)
      // Send auth token
      ws.send(JSON.stringify({ type: 'auth', token }))
    }

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      
      if (data.type === 'console') {
        const newLine: ConsoleLine = {
          id: Math.random().toString(36).substr(2, 9),
          timestamp: new Date(),
          content: data.data,
          type: detectLineType(data.data)
        }
        setLines(prev => [...prev.slice(-999), newLine])
      } else if (data.type === 'system') {
        const newLine: ConsoleLine = {
          id: Math.random().toString(36).substr(2, 9),
          timestamp: new Date(),
          content: `[SYSTEM] ${data.message}`,
          type: 'system'
        }
        setLines(prev => [...prev, newLine])
      }
    }

    ws.onclose = () => {
      console.log('WebSocket disconnected')
      setIsConnected(false)
    }

    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
    }

    return () => {
      ws.close()
    }
  }, [serverId, token])

  // Detect line type based on content
  const detectLineType = (content: string): ConsoleLine['type'] => {
    const lower = content.toLowerCase()
    if (lower.includes('error') || lower.includes('exception')) return 'error'
    if (lower.includes('warn')) return 'warn'
    if (lower.includes('>')) return 'command'
    return 'info'
  }

  // Send command
  const sendCommand = useCallback(() => {
    if (!command.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return

    // Add to history
    setCommandHistory(prev => [command, ...prev.slice(0, 49)])
    setHistoryIndex(-1)

    // Send to server
    wsRef.current.send(JSON.stringify({
      type: 'command',
      command: command.trim()
    }))

    // Show command in console
    const newLine: ConsoleLine = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date(),
      content: `> ${command.trim()}`,
      type: 'command'
    }
    setLines(prev => [...prev, newLine])

    setCommand("")
  }, [command])

  // Handle keyboard shortcuts
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      sendCommand()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (historyIndex < commandHistory.length - 1) {
        const newIndex = historyIndex + 1
        setHistoryIndex(newIndex)
        setCommand(commandHistory[newIndex])
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIndex > 0) {
        const newIndex = historyIndex - 1
        setHistoryIndex(newIndex)
        setCommand(commandHistory[newIndex])
      } else if (historyIndex === 0) {
        setHistoryIndex(-1)
        setCommand("")
      }
    }
  }

  // Clear console
  const clearConsole = () => {
    setLines([])
  }

  // Export logs
  const exportLogs = () => {
    const content = lines
      .map(l => `[${l.timestamp.toLocaleTimeString()}] ${l.content}`)
      .join('\n')
    
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `console-${serverId}-${new Date().toISOString()}.log`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  // ANSI color parser (basic)
  const parseAnsi = (content: string) => {
    // Remove ANSI codes for now, can be enhanced later
    return content.replace(/\[\d+m/g, '')
  }

  if (!serverId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Console</h1>
          <p className="text-muted-foreground">
            Access your server console in real-time
          </p>
        </div>

        <Card>
          <CardContent className="p-12 text-center">
            <Terminal className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">
              Select a server from the dashboard to view its console
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Console</h1>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>Server ID: {serverId}</span>
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
            <span>{isConnected ? 'Connected' : 'Disconnected'}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoScroll(!autoScroll)}
          >
            {autoScroll ? <Pause className="h-4 w-4 mr-1" /> : <Play className="h-4 w-4 mr-1" />}
            {autoScroll ? 'Pause' : 'Resume'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={clearConsole}
          >
            <Trash2 className="h-4 w-4 mr-1" />
            Clear
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportLogs}
          >
            <Download className="h-4 w-4 mr-1" />
            Export
          </Button>
        </div>
      </div>

      <Card className="flex-1 flex flex-col">
        <CardContent className="flex-1 p-0 flex flex-col">
          <div className="flex-1 bg-black font-mono text-sm p-4 overflow-auto console-output">
            {lines.map((line) => (
              <div
                key={line.id}
                className={`mb-1 ${
                  line.type === 'error' ? 'text-red-400' :
                  line.type === 'warn' ? 'text-yellow-400' :
                  line.type === 'command' ? 'text-cyan-400' :
                  line.type === 'system' ? 'text-purple-400' :
                  'text-gray-300'
                }`}
              >
                <span className="text-gray-600 mr-2">
                  {line.timestamp.toLocaleTimeString()}
                </span>
                <span>{parseAnsi(line.content)}</span>
              </div>
            ))}
            <div ref={consoleEndRef} />
          </div>

          <div className="p-4 border-t bg-card flex items-center gap-2">
            <span className="text-green-500 font-mono">{'>'}</span>
            <Input
              ref={inputRef}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Enter command..."
              className="font-mono"
              disabled={!isConnected}
            />
            <Button
              onClick={sendCommand}
              disabled={!command.trim() || !isConnected}
              size="icon"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
