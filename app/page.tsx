'use client';

import { useState, useEffect, useRef } from 'react';

type Operation = 'add' | 'subtract' | 'multiply' | 'divide';
type Tab = 'calculator' | 'chat';

interface MCPRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params?: {
    name?: string;
    arguments?: Record<string, unknown>;
    protocolVersion?: string;
    capabilities?: Record<string, unknown>;
    clientInfo?: { name: string; version: string };
  };
}

interface MCPResponse {
  jsonrpc: '2.0';
  id: number;
  result?: {
    protocolVersion?: string;
    capabilities?: Record<string, unknown>;
    serverInfo?: { name: string; version: string; description?: string };
    tools?: Array<{ name: string; description: string; inputSchema: unknown }>;
    content?: Array<{ type: string; text: string }>;
  };
  error?: {
    code: number;
    message: string;
  };
}

interface ServerInfo {
  name: string;
  version: string;
  description?: string;
  protocolVersion: string;
  capabilities: Record<string, unknown>;
  status: string;
  availableMethods: string[];
  notifications: string[];
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ChatLogEntry {
  request: {
    url: string;
    method: string;
    body: unknown;
  };
  response: unknown;
  messages?: ChatMessage[];
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('calculator');
  
  // Calculator state
  const [a, setA] = useState<string>('');
  const [b, setB] = useState<string>('');
  const [operation, setOperation] = useState<Operation>('add');
  const [result, setResult] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [isInitialized, setIsInitialized] = useState<boolean>(false);
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [requestId, setRequestId] = useState<number>(1);
  const [toolCallLog, setToolCallLog] = useState<Array<{ method: string; request: string; response: string }>>([]);

  // Chat state
  const [chatInput, setChatInput] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatLog, setChatLog] = useState<ChatLogEntry[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Fetch server info on mount
  useEffect(() => {
    fetchServerInfo();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const fetchServerInfo = async () => {
    try {
      const response = await fetch('/api/mcp');
      const data = await response.json();
      setServerInfo(data);
    } catch (err) {
      console.error('Failed to fetch server info:', err);
    }
  };

  // Calculator functions
  const initializeMCP = async () => {
    setLoading(true);
    try {
      const id = requestId;
      setRequestId(prev => prev + 1);
      
      const request: MCPRequest = {
        jsonrpc: '2.0',
        id,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: {
            name: 'MCP Calculator Client',
            version: '1.0.0',
          },
        },
      };

      const requestStr = JSON.stringify(request, null, 2);
      
      const response = await fetch('/api/mcp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: requestStr,
      });

      const data: MCPResponse = await response.json();
      const responseStr = JSON.stringify(data, null, 2);

      setToolCallLog(prev => [...prev, { method: 'initialize', request: requestStr, response: responseStr }]);

      if (data.error) {
        setError(`Initialize failed: ${data.error.message}`);
        setLoading(false);
        return;
      }

      if (data.result?.serverInfo) {
        await fetch('/api/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: null, method: 'notifications/initialized' }),
        });
        setIsInitialized(true);
        setError('');
      }
    } catch (err) {
      setError('Failed to connect to MCP server');
    } finally {
      setLoading(false);
    }
  };

  const calculate = async () => {
    if (!isInitialized) {
      setError('Click "Connect" button first to initialize MCP connection.');
      return;
    }

    setLoading(true);
    setError('');
    setResult('');

    const numA = parseFloat(a);
    const numB = parseFloat(b);

    if (isNaN(numA) || isNaN(numB)) {
      setError('Please enter valid numbers');
      setLoading(false);
      return;
    }

    try {
      const id = requestId;
      setRequestId(prev => prev + 1);
      
      const request: MCPRequest = {
        jsonrpc: '2.0',
        id,
        method: 'tools/call',
        params: {
          name: 'calculator',
          arguments: { operation, a: numA, b: numB },
        },
      };

      const requestStr = JSON.stringify(request, null, 2);

      const response = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestStr,
      });

      const data: MCPResponse = await response.json();
      const responseStr = JSON.stringify(data, null, 2);

      setToolCallLog(prev => [...prev, { method: 'tools/call', request: requestStr, response: responseStr }]);

      if (data.error) {
        setError(data.error.message);
      } else if (data.result?.content?.[0]?.text) {
        setResult(data.result.content[0].text);
      }
    } catch (err) {
      setError('Failed to connect to MCP server');
    } finally {
      setLoading(false);
    }
  };

  // Chat functions
  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;

    const userMessage: ChatMessage = { role: 'user', content: chatInput };
    setChatMessages(prev => [...prev, userMessage]);
    setChatInput('');
    setChatLoading(true);

    try {
      const requestBody = {
        model: 'mcp-calculator',
        messages: [...chatMessages, userMessage],
      };

      const requestStr = JSON.stringify(requestBody, null, 2);

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestStr,
      });

      const data = await response.json();
      const responseStr = JSON.stringify(data, null, 2);

      // Log the request/response
      setChatLog(prev => [...prev, {
        request: { url: '/api/chat', method: 'POST', body: requestBody },
        response: data,
        messages: [...chatMessages, userMessage]
      }]);

      // Add assistant response
      if (data.choices?.[0]?.message?.content) {
        const assistantMessage: ChatMessage = {
          role: 'assistant',
          content: data.choices[0].message.content
        };
        setChatMessages(prev => [...prev, assistantMessage]);
      }
    } catch (err) {
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: 'エラーが発生しました。'
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  const getOperationSymbol = (op: Operation): string => {
    switch (op) {
      case 'add': return '+';
      case 'subtract': return '-';
      case 'multiply': return '×';
      case 'divide': return '÷';
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans">
      <main className="max-w-6xl mx-auto py-16 px-4">
        <h1 className="text-3xl font-semibold text-center text-black dark:text-zinc-50 mb-2">
          MCP Demo
        </h1>
        <p className="text-center text-zinc-600 dark:text-zinc-400 mb-6">
          Model Context Protocol with OpenAI-Compatible Chat
        </p>

        {/* Tabs */}
        <div className="flex gap-2 mb-6 justify-center">
          <button
            onClick={() => setActiveTab('calculator')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'calculator'
                ? 'bg-blue-600 text-white'
                : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            Direct MCP
          </button>
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              activeTab === 'chat'
                ? 'bg-blue-600 text-white'
                : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
            }`}
          >
            Chat with Tools
          </button>
        </div>

        {activeTab === 'calculator' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Calculator Column */}
            <div className="space-y-6">
              {/* Server Info */}
              <div className="bg-white dark:bg-zinc-900 rounded-lg p-6 shadow-sm border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold text-black dark:text-zinc-100">Server Info</h2>
                  <div className="flex items-center gap-2">
                    <div className={`w-3 h-3 rounded-full ${isInitialized ? 'bg-green-500' : 'bg-yellow-500'}`} />
                    <span className="text-sm text-zinc-600 dark:text-zinc-400">
                      {isInitialized ? 'Connected' : 'Not Connected'}
                    </span>
                  </div>
                </div>
                
                {serverInfo && (
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Server:</span>
                      <span className="font-medium">{serverInfo.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Version:</span>
                      <span className="font-medium">{serverInfo.version}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Protocol:</span>
                      <span className="font-medium">{serverInfo.protocolVersion}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 pt-2">
                      {serverInfo.availableMethods.map(m => (
                        <span key={m} className="px-2 py-0.5 text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded">
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  onClick={initializeMCP}
                  disabled={loading || isInitialized}
                  className="w-full mt-4 h-10 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
                >
                  {loading ? 'Connecting...' : isInitialized ? 'Connected ✓' : 'Connect'}
                </button>
              </div>

              {/* Calculator */}
              <div className="bg-white dark:bg-zinc-900 rounded-lg p-6 shadow-sm border border-zinc-200 dark:border-zinc-800">
                <h2 className="text-lg font-semibold text-black dark:text-zinc-100 mb-4">Calculator</h2>
                
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Number A</label>
                      <input
                        type="number"
                        value={a}
                        onChange={(e) => setA(e.target.value)}
                        className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-800 text-black dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Number B</label>
                      <input
                        type="number"
                        value={b}
                        onChange={(e) => setB(e.target.value)}
                        className="w-full px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-800 text-black dark:text-zinc-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {(['add', 'subtract', 'multiply', 'divide'] as Operation[]).map((op) => (
                      <button
                        key={op}
                        onClick={() => setOperation(op)}
                        disabled={!isInitialized}
                        className={`px-3 py-2 rounded-md font-medium transition-colors disabled:opacity-50 ${
                          operation === op
                            ? 'bg-blue-600 text-white'
                            : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {getOperationSymbol(op)}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={calculate}
                    disabled={loading || !isInitialized}
                    className="w-full h-12 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 disabled:opacity-50"
                  >
                    {loading ? 'Calculating...' : 'Calculate'}
                  </button>

                  {result && (
                    <div className="p-4 bg-green-100 dark:bg-green-900 rounded-md">
                      <p className="text-sm font-medium text-green-800 dark:text-green-200">Result:</p>
                      <p className="text-2xl font-bold text-green-700 dark:text-green-100">{result}</p>
                    </div>
                  )}

                  {error && (
                    <div className="p-4 bg-red-100 dark:bg-red-900 rounded-md">
                      <p className="text-red-700 dark:text-red-100">{error}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Log Column */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg p-6 shadow-sm border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-black dark:text-zinc-100">MCP Request/Response</h2>
                {toolCallLog.length > 0 && (
                  <button onClick={() => setToolCallLog([])} className="text-xs text-zinc-500">Clear</button>
                )}
              </div>

              {toolCallLog.length === 0 ? (
                <div className="text-center py-12 text-zinc-400">
                  <p>No requests yet.</p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[600px] overflow-y-auto">
                  {toolCallLog.map((log, index) => (
                    <div key={index} className="border border-zinc-200 dark:border-zinc-700 rounded-md overflow-hidden">
                      <div className="bg-zinc-100 dark:bg-zinc-800 px-3 py-2">
                        <span className="px-2 py-0.5 text-xs font-medium bg-blue-600 text-white rounded">
                          {log.method}
                        </span>
                      </div>
                      <div className="p-3 space-y-2">
                        <pre className="text-xs bg-zinc-50 dark:bg-zinc-950 p-2 rounded overflow-x-auto text-zinc-700 dark:text-zinc-300">
                          {log.request}
                        </pre>
                        <pre className="text-xs bg-zinc-50 dark:bg-zinc-950 p-2 rounded overflow-x-auto text-zinc-700 dark:text-zinc-300">
                          {log.response}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chat Column */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg p-6 shadow-sm border border-zinc-200 dark:border-zinc-800">
              <h2 className="text-lg font-semibold text-black dark:text-zinc-100 mb-4">Chat with Calculator</h2>
              <p className="text-sm text-zinc-500 mb-4">
                自然言語で計算を依頼できます。例: 「10 + 5」「100 ÷ 7」など
              </p>

              {/* Messages */}
              <div className="h-[400px] overflow-y-auto border border-zinc-200 dark:border-zinc-700 rounded-md p-4 mb-4 bg-zinc-50 dark:bg-zinc-950">
                {chatMessages.length === 0 ? (
                  <div className="text-center text-zinc-400 py-8">
                    <p>チャットを始めましょう</p>
                    <p className="text-sm mt-2">「10 + 5」などの計算を依頼できます</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {chatMessages.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[80%] p-3 rounded-lg ${
                          msg.role === 'user'
                            ? 'bg-blue-600 text-white'
                            : msg.role === 'assistant'
                              ? 'bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white'
                              : 'bg-gray-100 text-gray-800'
                        }`}>
                          <pre className="whitespace-pre-wrap text-sm font-sans">{msg.content}</pre>
                        </div>
                      </div>
                    ))}
                    {chatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-zinc-200 dark:bg-zinc-800 p-3 rounded-lg">
                          <div className="flex gap-1">
                            <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" />
                            <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                            <div className="w-2 h-2 bg-zinc-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                          </div>
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                )}
              </div>

              {/* Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !chatLoading && sendChatMessage()}
                  placeholder="メッセージを入力..."
                  disabled={chatLoading}
                  className="flex-1 px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-800 text-black dark:text-zinc-100"
                />
                <button
                  onClick={sendChatMessage}
                  disabled={chatLoading || !chatInput.trim()}
                  className="px-6 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </div>

            {/* Chat Log Column */}
            <div className="bg-white dark:bg-zinc-900 rounded-lg p-6 shadow-sm border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-black dark:text-zinc-100">API Request/Response</h2>
                {chatLog.length > 0 && (
                  <button onClick={() => setChatLog([])} className="text-xs text-zinc-500">Clear</button>
                )}
              </div>

              {chatLog.length === 0 ? (
                <div className="text-center py-12 text-zinc-400">
                  <p>No API calls yet.</p>
                  <p className="text-sm mt-2">Send a message to see the log.</p>
                </div>
              ) : (
                <div className="space-y-4 max-h-[600px] overflow-y-auto">
                  {chatLog.map((log, index) => (
                    <div key={index} className="border border-zinc-200 dark:border-zinc-700 rounded-md overflow-hidden">
                      <div className="bg-zinc-100 dark:bg-zinc-800 px-3 py-2">
                        <span className="px-2 py-0.5 text-xs font-medium bg-green-600 text-white rounded">
                          POST /api/chat
                        </span>
                      </div>
                      <div className="p-3 space-y-2">
                        <div>
                          <p className="text-xs text-zinc-500 mb-1">Request:</p>
                          <pre className="text-xs bg-zinc-50 dark:bg-zinc-950 p-2 rounded overflow-x-auto text-zinc-700 dark:text-zinc-300">
                            {JSON.stringify(log.request, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <p className="text-xs text-zinc-500 mb-1">Response:</p>
                          <pre className="text-xs bg-zinc-50 dark:bg-zinc-950 p-2 rounded overflow-x-auto text-zinc-700 dark:text-zinc-300">
                            {JSON.stringify(log.response, null, 2)}
                          </pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
