"use client"

import { useEffect, useRef, useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ThemeToggle } from "@/components/theme-toggle"

type ToolProperty = {
  type: string
  description: string
  enum?: string[]
}

type Tool = {
  name: string
  description: string
  inputSchema: {
    type: "object"
    properties: Record<string, ToolProperty>
    required: string[]
  }
}

type Message = { role: "user" | "assistant"; content: string }

type ToolCallLog = {
  name: string
  args: Record<string, unknown>
  result: string
  userMessage: string
}

const SUGGESTIONS = [
  "コズモはなにがすき？",
  "10 + 5",
  "コズモの性格は？",
  "コズモのこと全部教えて",
]

export default function Home() {
  // MCP state
  const [tools, setTools] = useState<Tool[]>([])
  const [selectedTool, setSelectedTool] = useState("")
  const [toolArgs, setToolArgs] = useState<Record<string, string>>({})
  const [mcpResult, setMcpResult] = useState("")
  const [mcpLoading, setMcpLoading] = useState(false)

  // Chat state
  const [message, setMessage] = useState("")
  const [messages, setMessages] = useState<Message[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [toolCallLogs, setToolCallLogs] = useState<ToolCallLog[]>([])
  const isComposingRef = useRef(false)
  const scrollBottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollBottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, chatLoading])

  const fetchTools = async () => {
    setMcpLoading(true)
    setMcpResult("")
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      })
      const data = await res.json()
      if (data.result?.tools) setTools(data.result.tools)
    } catch (e) {
      setMcpResult(`Error: ${e}`)
    } finally {
      setMcpLoading(false)
    }
  }

  const callTool = async () => {
    if (!selectedTool) return
    setMcpLoading(true)
    setMcpResult("")
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: selectedTool, arguments: toolArgs },
        }),
      })
      const data = await res.json()
      setMcpResult(JSON.stringify(data, null, 2))
    } catch (e) {
      setMcpResult(`Error: ${e}`)
    } finally {
      setMcpLoading(false)
    }
  }

  const sendMessage = async () => {
    const text = message.trim()
    if (!text || chatLoading) return
    setMessage("")
    const next: Message[] = [...messages, { role: "user", content: text }]
    setMessages(next)
    setChatLoading(true)
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      })
      const data = await res.json()

      // Extract tool calls from response
      if (data.toolCalls?.length > 0) {
        setToolCallLogs((prev) => [
          ...prev,
          ...data.toolCalls.map((tc: { name: string; arguments: Record<string, unknown>; result: string }) => ({
            name: tc.name,
            args: tc.arguments,
            result: tc.result,
            userMessage: text,
          })),
        ])
      }

      const content = data.choices?.[0]?.message?.content
      const reply: Message = {
        role: "assistant",
        content:
          content ??
          (data.error?.message
            ? `エラー: ${data.error.message}`
            : "応答を取得できませんでした"),
      }
      setMessages([...next, reply])
    } catch (e) {
      setMessages([...next, { role: "assistant", content: `エラー: ${e}` }])
    } finally {
      setChatLoading(false)
    }
  }

  const selectedToolData = tools.find((t) => t.name === selectedTool)

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto max-w-5xl px-4 py-8">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">MCP Server Demo</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              MCPツールの操作とAIアシスタントのデモ
            </p>
          </div>
          <ThemeToggle />
        </div>

        <Tabs defaultValue="chat">
          <TabsList>
            <TabsTrigger value="mcp">MCP Tools</TabsTrigger>
            <TabsTrigger value="chat">Chat</TabsTrigger>
          </TabsList>

          {/* ── MCP Tools ── */}
          <TabsContent value="mcp">
            <Card className="max-w-2xl">
              <CardHeader>
                <CardTitle>Tool Explorer</CardTitle>
                <CardDescription>MCPツールを確認・実行する</CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Fetch */}
                <div className="flex items-center gap-2">
                  <Button
                    onClick={fetchTools}
                    disabled={mcpLoading}
                    size="sm"
                    variant={tools.length > 0 ? "outline" : "default"}
                  >
                    {mcpLoading && !selectedTool ? "取得中…" : "ツール一覧を取得"}
                  </Button>
                  {tools.length > 0 && (
                    <Badge variant="secondary">{tools.length} tools</Badge>
                  )}
                </div>

                {/* Tool selector */}
                {tools.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-1.5">
                      <Label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                        ツール
                      </Label>
                      <Select
                        value={selectedTool}
                        onChange={(e) => {
                          setSelectedTool(e.target.value)
                          setToolArgs({})
                          setMcpResult("")
                        }}
                      >
                        <option value="">選択してください…</option>
                        {tools.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </>
                )}

                {/* Tool detail + params */}
                {selectedToolData && (
                  <>
                    {/* Info */}
                    <div className="rounded-lg bg-muted/60 px-3 py-2.5 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-medium">{selectedToolData.name}</span>
                        <Badge variant="outline" className="text-[10px]">tool</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {selectedToolData.description}
                      </p>
                    </div>

                    {/* Parameters */}
                    {Object.keys(selectedToolData.inputSchema.properties ?? {}).length > 0 && (
                      <div className="space-y-3">
                        {Object.entries(selectedToolData.inputSchema.properties ?? {}).map(
                          ([key, schema]) => (
                            <div key={key} className="space-y-1.5">
                              <Label className="text-xs uppercase tracking-widest text-muted-foreground font-medium gap-1.5">
                                {key}
                                <Badge variant="secondary" className="normal-case font-normal text-[10px]">
                                  {schema.type}
                                </Badge>
                              </Label>
                              {schema.enum ? (
                                <Select
                                  value={toolArgs[key] ?? ""}
                                  onChange={(e) =>
                                    setToolArgs({ ...toolArgs, [key]: e.target.value })
                                  }
                                >
                                  <option value="">選択してください…</option>
                                  {schema.enum.map((v) => (
                                    <option key={v} value={v}>{v}</option>
                                  ))}
                                </Select>
                              ) : (
                                <Input
                                  type={schema.type === "number" ? "number" : "text"}
                                  value={toolArgs[key] ?? ""}
                                  onChange={(e) =>
                                    setToolArgs({ ...toolArgs, [key]: e.target.value })
                                  }
                                  placeholder={schema.description}
                                />
                              )}
                            </div>
                          )
                        )}
                        <Button
                          onClick={callTool}
                          disabled={mcpLoading}
                          size="sm"
                          className="w-full"
                        >
                          {mcpLoading ? "実行中…" : "実行する"}
                        </Button>
                      </div>
                    )}
                  </>
                )}

                {/* Result */}
                {mcpResult && (
                  <>
                    <Separator />
                    <div className="space-y-1.5">
                      <Label className="text-xs uppercase tracking-widest text-muted-foreground font-medium">
                        結果
                      </Label>
                      <pre className="max-h-64 overflow-auto rounded-lg bg-muted px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap break-all font-mono">
                        {mcpResult}
                      </pre>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* ── Chat ── */}
          <TabsContent value="chat">
            <div className="flex gap-3 h-[65vh] min-h-[480px]">
              {/* Chat Card */}
              <Card className="flex-1 min-w-0 flex flex-col">
                <CardHeader className="shrink-0 border-b">
                  <CardTitle>AI Chat</CardTitle>
                  <CardDescription>
                    計算（例: 10 + 5）やコズモについて聞いてみよう
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex-1 min-h-0 overflow-hidden px-0">
                  <ScrollArea className="h-full">
                    <div className="px-4 py-4">
                      {messages.length === 0 ? (
                        /* Empty state */
                        <div className="flex flex-col items-center gap-4 pt-8 text-center">
                          <p className="text-sm text-muted-foreground">
                            メッセージを送ってみよう
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            {SUGGESTIONS.map((s) => (
                              <Button
                                key={s}
                                variant="outline"
                                size="sm"
                                onClick={() => setMessage(s)}
                                className="rounded-full text-xs"
                              >
                                {s}
                              </Button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        /* Messages */
                        <div className="space-y-3">
                          {messages.map((msg, i) => (
                            <div
                              key={i}
                              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                            >
                              <div
                                className={[
                                  "max-w-[78%] break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                                  msg.role === "user"
                                    ? "rounded-br-sm bg-primary text-primary-foreground whitespace-pre-wrap"
                                    : "rounded-bl-sm bg-muted text-foreground",
                                ].join(" ")}
                              >
                                {msg.role === "user" ? (
                                  msg.content
                                ) : (
                                  <ReactMarkdown
                                    remarkPlugins={[remarkGfm]}
                                    components={{
                                      p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                      ul: ({ children }) => <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>,
                                      ol: ({ children }) => <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>,
                                      li: ({ children }) => <li className="mb-0.5">{children}</li>,
                                      strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                                      code: ({ children }) => (
                                        <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-xs dark:bg-white/10">
                                          {children}
                                        </code>
                                      ),
                                      pre: ({ children }) => (
                                        <pre className="mb-2 overflow-x-auto rounded-lg bg-black/10 p-3 font-mono text-xs last:mb-0 dark:bg-white/10">
                                          {children}
                                        </pre>
                                      ),
                                      h1: ({ children }) => <h1 className="mb-1 text-base font-semibold">{children}</h1>,
                                      h2: ({ children }) => <h2 className="mb-1 text-sm font-semibold">{children}</h2>,
                                      h3: ({ children }) => <h3 className="mb-1 text-sm font-medium">{children}</h3>,
                                      blockquote: ({ children }) => (
                                        <blockquote className="mb-2 border-l-2 border-current pl-3 opacity-80 last:mb-0">
                                          {children}
                                        </blockquote>
                                      ),
                                      a: ({ href, children }) => (
                                        <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 opacity-90 hover:opacity-100">
                                          {children}
                                        </a>
                                      ),
                                    }}
                                  >
                                    {msg.content}
                                  </ReactMarkdown>
                                )}
                              </div>
                            </div>
                          ))}

                          {/* Loading dots */}
                          {chatLoading && (
                            <div className="flex justify-start">
                              <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-muted px-4 py-3">
                                {[0, 160, 320].map((delay) => (
                                  <span
                                    key={delay}
                                    className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50 animate-bounce"
                                    style={{ animationDelay: `${delay}ms` }}
                                  />
                                ))}
                              </div>
                            </div>
                          )}

                          <div ref={scrollBottomRef} />
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                </CardContent>

                <CardFooter className="shrink-0 items-end gap-2">
                  <Textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onCompositionStart={() => { isComposingRef.current = true }}
                    onCompositionEnd={() => { isComposingRef.current = false }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !isComposingRef.current) {
                        e.preventDefault()
                        sendMessage()
                      }
                    }}
                    placeholder="メッセージを入力… (Shift+Enter で改行)"
                    disabled={chatLoading}
                    className="min-h-[40px] max-h-32"
                  />
                  <Button
                    onClick={sendMessage}
                    disabled={chatLoading || !message.trim()}
                  >
                    送信
                  </Button>
                </CardFooter>
              </Card>

              {/* Tool Call Log Panel */}
              <Card className="w-56 shrink-0 flex flex-col">
                <CardHeader className="shrink-0 border-b">
                  <div className="flex items-center justify-between">
                    <CardTitle>ツール呼び出し</CardTitle>
                    {toolCallLogs.length > 0 && (
                      <Badge variant="secondary" className="text-xs">{toolCallLogs.length}</Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex-1 min-h-0 overflow-hidden p-0">
                <ScrollArea className="h-full bg-muted/30">
                  <div className="p-3">
                    {toolCallLogs.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-16 text-center">
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          ツールはまだ<br />呼ばれていません
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {[...toolCallLogs].reverse().map((log, i) => (
                          <div
                            key={i}
                            className={[
                              "rounded-lg border p-2.5 space-y-2",
                              i === 0
                                ? "bg-emerald-100 border-emerald-500 dark:bg-emerald-900/40 dark:border-emerald-500"
                                : "bg-background",
                            ].join(" ")}
                          >
                            {/* Tool name + trigger message */}
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className={i === 0 ? "text-[10px] border-emerald-600 text-emerald-800 bg-emerald-100 dark:bg-emerald-900/50 dark:text-emerald-300" : "text-[10px]"}
                                >
                                  {log.name}
                                </Badge>
                                {i === 0 && (
                                  <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold">最新</span>
                                )}
                              </div>
                              <p className="text-[10px] text-muted-foreground truncate" title={log.userMessage}>
                                &ldquo;{log.userMessage}&rdquo;
                              </p>
                            </div>
                            {/* Args */}
                            <div>
                              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">引数</p>
                              <pre className="bg-muted rounded px-2 py-1 text-[10px] font-mono overflow-auto whitespace-pre-wrap break-all leading-relaxed">
                                {JSON.stringify(log.args, null, 2)}
                              </pre>
                            </div>
                            {/* Result */}
                            <div>
                              <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">結果</p>
                              <p className="font-mono text-[11px] bg-muted rounded px-2 py-1 break-all">{log.result}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
