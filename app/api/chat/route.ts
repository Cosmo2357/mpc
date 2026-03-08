// ============================================================================
// OpenAI-compatible Chat API with MCP Tools
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { mcpServer } from '../mcp/server';
import { MCPTool } from '../mcp/types';
import { config } from '../../lib/config';

// ============================================================================
// Types
// ============================================================================

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
}

interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface OpenAIChatRequest {
  model: string;
  messages: OpenAIMessage[];
  tools?: OpenAIDefinedTool[];
  tool_choice?: string | { type: 'function'; function: { name: string } };
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

interface OpenAIDefinedTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: unknown;
  };
}

interface OpenAIChatResponse {
  id: string;
  model: string;
  choices: {
    index: number;
    message: {
      role: 'assistant';
      content: string | null;
      tool_calls?: OpenAIToolCall[];
    };
    finish_reason: 'stop' | 'length' | 'tool_calls' | 'content_filter';
  }[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// ============================================================================
// OpenAI API Client
// ============================================================================

async function callOpenAI(
  messages: OpenAIMessage[],
  tools: OpenAIDefinedTool[]
): Promise<OpenAIChatResponse> {
  const apiKey = config.openai.apiKey;
  const baseUrl = config.openai.baseUrl;
  const model = config.openai.model;

  if (!apiKey) {
    throw new Error('OpenAI API key not configured');
  }

  const body: Record<string, unknown> = {
    model,
    messages,
  };

  // Only add tools and tool_choice if tools are available
  if (tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenAI API error: ${response.status} - ${error}`);
  }

  return response.json();
}

// ============================================================================
// Execute MCP Tool
// ============================================================================

function executeTool(name: string, args: Record<string, unknown>): string {
  const request = {
    jsonrpc: '2.0' as const,
    id: Date.now(),
    method: 'tools/call' as const,
    params: {
      name,
      arguments: args,
    },
  };

  const data = mcpServer.processRequest(request);

  if (!data) return 'No result';

  if ('error' in data) {
    return `Error: ${(data as { error: { message: string } }).error.message}`;
  }

  const result = (data as { result?: { content?: Array<{ text?: string }> } }).result;
  if (result?.content?.[0]?.text) {
    return result.content[0].text;
  }

  return 'No result';
}

// ============================================================================
// Simple Pattern Matching AI (fallback when no API key)
// ============================================================================

function generateSimpleResponse(messages: OpenAIMessage[], tools: MCPTool[]): {
  content: string | null;
  toolCalls?: Array<{ name: string; arguments: Record<string, unknown> }>;
} {
  const lastMessage = messages[messages.length - 1];
  const userInput = lastMessage.content.toLowerCase();

  const calculatorTool = tools.find(t => t.name === 'calculator');
  if (!calculatorTool) {
    return { content: 'No tools available.' };
  }

  // Parse calculator operations
  const addMatch = userInput.match(/(\d+)\s*\+\s*(\d+)/);
  const subtractMatch = userInput.match(/(\d+)\s*[-−]\s*(\d+)/);
  const multiplyMatch = userInput.match(/(\d+)\s*[*×x]\s*(\d+)/);
  const divideMatch = userInput.match(/(\d+)\s*[/÷]\s*(\d+)/);

  if (addMatch) {
    return {
      content: null,
      toolCalls: [{
        name: 'calculator',
        arguments: { operation: 'add', a: parseFloat(addMatch[1]), b: parseFloat(addMatch[2]) }
      }]
    };
  }
  if (subtractMatch) {
    return {
      content: null,
      toolCalls: [{
        name: 'calculator',
        arguments: { operation: 'subtract', a: parseFloat(subtractMatch[1]), b: parseFloat(subtractMatch[2]) }
      }]
    };
  }
  if (multiplyMatch) {
    return {
      content: null,
      toolCalls: [{
        name: 'calculator',
        arguments: { operation: 'multiply', a: parseFloat(multiplyMatch[1]), b: parseFloat(multiplyMatch[2]) }
      }]
    };
  }
  if (divideMatch) {
    return {
      content: null,
      toolCalls: [{
        name: 'calculator',
        arguments: { operation: 'divide', a: parseFloat(divideMatch[1]), b: parseFloat(divideMatch[2]) }
      }]
    };
  }

  // Keywords
  if (userInput.includes('足す') || userInput.includes('足し算') || userInput.includes('plus')) {
    const nums = userInput.match(/\d+/g);
    if (nums && nums.length >= 2) {
      return {
        content: null,
        toolCalls: [{
          name: 'calculator',
          arguments: { operation: 'add', a: parseFloat(nums[0]), b: parseFloat(nums[1]) }
        }]
      };
    }
  }

  // Cosmo tool - check for keywords about the cat
  const cosmoKeywords = ['cosmo', 'コズモ', 'こずも', '猫', 'ペット', '飼い主'];
  if (cosmoKeywords.some(keyword => userInput.includes(keyword))) {
    // Determine what info type to fetch
    let infoType = 'basic';
    if (userInput.includes('性格') || userInput.includes('特徴') || userInput.includes('personality')) {
      infoType = 'personality';
    } else if (userInput.includes('好き') || userInput.includes('すき') || userInput.includes('お気に入り') || userInput.includes('favorite')) {
      infoType = 'favorite';
    } else if (userInput.includes('全部') || userInput.includes('すべて') || userInput.includes('all') || userInput.includes('everything')) {
      infoType = 'all';
    }
    return {
      content: null,
      toolCalls: [{
        name: 'cosmo',
        arguments: { info_type: infoType }
      }]
    };
  }
  if (userInput.includes('引く') || userInput.includes('引き算') || userInput.includes('minus')) {
    const nums = userInput.match(/\d+/g);
    if (nums && nums.length >= 2) {
      return {
        content: null,
        toolCalls: [{
          name: 'calculator',
          arguments: { operation: 'subtract', a: parseFloat(nums[0]), b: parseFloat(nums[1]) }
        }]
      };
    }
  }
  if (userInput.includes('掛ける') || userInput.includes('掛け算') || userInput.includes('multiply')) {
    const nums = userInput.match(/\d+/g);
    if (nums && nums.length >= 2) {
      return {
        content: null,
        toolCalls: [{
          name: 'calculator',
          arguments: { operation: 'multiply', a: parseFloat(nums[0]), b: parseFloat(nums[1]) }
        }]
      };
    }
  }
  if (userInput.includes('割る') || userInput.includes('割り算') || userInput.includes('divide')) {
    const nums = userInput.match(/\d+/g);
    if (nums && nums.length >= 2) {
      return {
        content: null,
        toolCalls: [{
          name: 'calculator',
          arguments: { operation: 'divide', a: parseFloat(nums[0]), b: parseFloat(nums[1]) }
        }]
      };
    }
  }

  // Default response
  return {
    content: `こんにちは！ヘルパー봇입니다。\n\n使えるツール:\n- 計算機: 「10 + 5」など計算\n- cosmo: 「コズモについて」「猫の情報」など\n\n何か聞いてください！`
  };
}

// ============================================================================
// Main Handler
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    const body: OpenAIChatRequest = await request.json();
    const { messages, model: _model } = body;

    // Reset MCP state
    mcpServer.reset();

    // Initialize MCP
    mcpServer.processRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: config.server.protocolVersion,
        capabilities: {},
        clientInfo: { name: 'OpenAI Client', version: '1.0.0' },
      },
    });

    // Get available tools from MCP
    const toolsListResponse = mcpServer.processRequest({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }) as { result?: { tools: MCPTool[] } };

    const mcpTools = toolsListResponse.result?.tools || [];

    // Convert to OpenAI format
    const openAITools: OpenAIDefinedTool[] = mcpTools.map(tool => ({
      type: 'function' as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      },
    }));

    // Check if we should use real LLM
    const useRealLLM = config.features.enableRealLLM && config.openai.apiKey;

    if (useRealLLM) {
      // Use real OpenAI API
      const systemMessage: OpenAIMessage = {
        role: 'system',
        content: 'You are a helpful assistant with access to tools.\n\nAvailable tools:\n1. calculator - Use this for any math calculations (add, subtract, multiply, divide)\n2. cosmo - Use this when user asks about Cosmo (a cat), pet information, or related topics. When user asks about Cosmo the cat, ALWAYS call this tool to get accurate information.\n\nWhen user asks about calculations, use the calculator tool. When user asks about Cosmo the cat or any cat-related questions, use the cosmo tool to get accurate information. Otherwise, respond naturally to the user\'s questions.'
      };

      const allMessages = [systemMessage, ...messages];

      // First call to OpenAI
      const aiResponse = await callOpenAI(allMessages, openAITools);
      const choice = aiResponse.choices[0];

      // If no tool calls, return directly
      if (!choice.message.tool_calls || choice.finish_reason !== 'tool_calls') {
        return NextResponse.json({ ...aiResponse, toolCalls: [] });
      }

      // Execute tool calls
      const toolResults: OpenAIMessage[] = [];
      const executedToolCalls: Array<{ name: string; arguments: Record<string, unknown>; result: string }> = [];
      for (const toolCall of choice.message.tool_calls) {
        const args = JSON.parse(toolCall.function.arguments);
        const result = executeTool(toolCall.function.name, args);
        toolResults.push({
          role: 'tool',
          content: result,
          tool_call_id: toolCall.id,
          name: toolCall.function.name,
        });
        executedToolCalls.push({ name: toolCall.function.name, arguments: args, result });
      }

      // Second call with tool results
      // Include the assistant message with tool_calls
      const messagesWithTools: OpenAIMessage[] = [
        ...allMessages,
        choice.message as OpenAIMessage,
        ...toolResults,
      ];
      const finalResponse = await callOpenAI(messagesWithTools, []);

      return NextResponse.json({ ...finalResponse, toolCalls: executedToolCalls });
    } else {
      // Use simple pattern matching
      const aiResponse = generateSimpleResponse(messages, mcpTools);

      if (!aiResponse.toolCalls) {
        return NextResponse.json({
          id: `chatcmpl-${Date.now()}`,
          model: _model || 'pattern-matcher',
          choices: [{
            index: 0,
            message: { role: 'assistant', content: aiResponse.content },
            finish_reason: 'stop',
          }],
          toolCalls: [],
        });
      }

      // Execute tool
      const toolCall0 = aiResponse.toolCalls[0];
      const toolResult = executeTool(toolCall0.name, toolCall0.arguments);

      return NextResponse.json({
        id: `chatcmpl-${Date.now()}`,
        model: _model || 'pattern-matcher',
        choices: [{
          index: 0,
          message: { role: 'assistant', content: toolResult },
          finish_reason: 'stop',
        }],
        toolCalls: [{
          name: toolCall0.name,
          arguments: toolCall0.arguments,
          result: toolResult,
        }],
      });
    }
  } catch (error) {
    console.error('[Chat API] Error:', error);
    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : 'Internal error', type: 'internal_error' } },
      { status: 500 }
    );
  }
}

// ============================================================================
// GET handler
// ============================================================================

export async function GET() {
  const useRealLLM = config.features.enableRealLLM && !!config.openai.apiKey;

  return NextResponse.json({
    endpoint: '/api/chat',
    description: 'OpenAI-compatible Chat API with MCP Tools',
    mode: useRealLLM ? 'openai' : 'pattern-matching',
    model: useRealLLM ? config.openai.model : 'N/A (pattern matching)',
    example: {
      model: 'mcp-calculator',
      messages: [{ role: 'user', content: 'What is 10 + 5?' }]
    }
  });
}
