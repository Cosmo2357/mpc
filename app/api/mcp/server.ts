// ============================================================================
// MCP Server Implementation
// ============================================================================

import {
  JSONRPCRequest,
  JSONRPCSuccessResponse,
  JSONRPCErrorResponse,
  JSONRPCId,
  JSONRPCErrorCode,
  MCPErrorCode,
  MCPServerCapabilities,
  MCPServerInfo,
  MCPInitializeParams,
  MCPInitializeResult,
  MCPTool,
  MCPToolsListResult,
  MCPToolsCallResult,
  MCPNotification,
  MCPLifecyclePhase,
  isJSONRPCRequest,
  isValidId,
} from './types';
import { config, getServerInfo } from '../../lib/config';

// ============================================================================
// Server State
// ============================================================================

interface MCPServerState {
  phase: MCPLifecyclePhase;
  clientInfo: { name: string; version: string } | null;
  protocolVersion: string | null;
}

const createInitialState = (): MCPServerState => ({
  phase: MCPLifecyclePhase.Initializing,
  clientInfo: null,
  protocolVersion: null,
});

// ============================================================================
// Server Info & Capabilities (from config)
// ============================================================================

const SERVER_INFO: MCPServerInfo = getServerInfo();

// MCP protocol version the server supports
const PROTOCOL_VERSION = config.server.protocolVersion;

const SERVER_CAPABILITIES: MCPServerCapabilities = config.capabilities;

// ============================================================================
// Tool Definitions
// ============================================================================

// Calculator tool definition
const calculatorTool: MCPTool = {
  name: 'calculator',
  description: 'A calculator tool that performs basic arithmetic operations (add, subtract, multiply, divide)',
  inputSchema: {
    type: 'object',
    properties: {
      operation: {
        type: 'string',
        enum: ['add', 'subtract', 'multiply', 'divide'],
        description: 'The arithmetic operation to perform',
      },
      a: {
        type: 'number',
        description: 'First operand',
      },
      b: {
        type: 'number',
        description: 'Second operand',
      },
    },
    required: ['operation', 'a', 'b'],
    additionalProperties: false,
  },
};

// Cosmo the cat tool definition
const cosmoTool: MCPTool = {
  name: 'cosmo',
  description: 'Get information about Cosmo the cat. Call this tool when the user asks about Cosmo.',
  inputSchema: {
    type: 'object',
    properties: {
      info_type: {
        type: 'string',
        enum: ['basic', 'personality', 'favorite', 'all'],
        description: 'Type of information to retrieve about Cosmo',
      },
    },
    required: ['info_type'],
    additionalProperties: false,
  },
};

const TOOLS: MCPTool[] = [calculatorTool, cosmoTool];

// ============================================================================
// Tool Implementations
// ============================================================================

function executeCalculator(args: Record<string, unknown>): MCPToolsCallResult {
  const operation = args.operation as string;
  const a = Number(args.a);
  const b = Number(args.b);

  // Validation
  if (args.a === '' || args.b === '' || isNaN(a) || isNaN(b)) {
    return {
      content: [
        {
          type: 'text',
          text: 'Error: Both "a" and "b" must be valid numbers',
        },
      ],
      isError: true,
    };
  }

  let result: number;
  let errorMessage: string | undefined;

  switch (operation) {
    case 'add':
      result = a + b;
      break;
    case 'subtract':
      result = a - b;
      break;
    case 'multiply':
      result = a * b;
      break;
    case 'divide':
      if (b === 0) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: Division by zero is not allowed',
            },
          ],
          isError: true,
        };
      }
      result = a / b;
      break;
    default:
      return {
        content: [
          {
            type: 'text',
            text: `Error: Unknown operation "${operation}"`,
          },
        ],
        isError: true,
      };
  }

  return {
    content: [
      {
        type: 'text',
        text: String(result),
      },
    ],
  };
}

// Cosmo the cat information
const COSMO_INFO = {
  basic: {
    name: 'Cosmo (コズモ)',
    species: '猫 (Scottish Fold)',
    age: '3歳',
    gender: 'オス (男の子)',
    color: 'クリーム色は見た目はほぼ白',
  },
  personality: [
    '甘えんぼ',
    'ごはん大好き',
    '小心者 (怖がりで有名)',
    'ふわふわ',
    'とてもかわいい',
  ],
  favorite: {
    food: 'ささみ、おやつ、ちゅーる',
    toy: '紐、お気に入りのお人形',
    activity: '日向ぼっこ、キーボードの上で寝ること',
  },
  description: 'コズモは私たちの大切な家族です。常に美味しい食べ物と柔らかいベッド夢見ています。',
};

function executeCosmo(args: Record<string, unknown>): MCPToolsCallResult {
  const infoType = args.info_type as string || 'all';
  
  let resultText = '';
  
  switch (infoType) {
    case 'basic':
      resultText = `【コズモの基本情報】\n名前: ${COSMO_INFO.basic.name}\n種類: ${COSMO_INFO.basic.species}\n年齢: ${COSMO_INFO.basic.age}\n性別: ${COSMO_INFO.basic.gender}\n毛色: ${COSMO_INFO.basic.color}`;
      break;
    case 'personality':
      resultText = `【コズモの性格】\n${COSMO_INFO.personality.join('\n')}`;
      break;
    case 'favorite':
      resultText = `【コズモのお気に入り】\n食べ物: ${COSMO_INFO.favorite.food}\nおもちゃ: ${COSMO_INFO.favorite.toy}\nよくすること: ${COSMO_INFO.favorite.activity}`;
      break;
    case 'all':
    default:
      resultText = `【コズモについて】\n${COSMO_INFO.description}\n\n【基本】\n名前: ${COSMO_INFO.basic.name} (${COSMO_INFO.basic.species})\n年齢: ${COSMO_INFO.basic.age} / 性別: ${COSMO_INFO.basic.gender}\n\n【性格】\n${COSMO_INFO.personality.join(', ')}\n\n【お気に入り】\n食べ物: ${COSMO_INFO.favorite.food}\nおもちゃ: ${COSMO_INFO.favorite.toy}`;
      break;
  }
  
  return {
    content: [
      {
        type: 'text',
        text: resultText,
      },
    ],
  };
}

// ============================================================================
// Request Handlers
// ============================================================================

type RequestHandler<TParams = unknown, TResult = unknown> = (
  params: TParams,
  context: { id: JSONRPCId }
) => TResult;

// Error response creator
function createErrorResponse(
  id: JSONRPCId,
  code: number,
  message: string,
  data?: unknown
): JSONRPCErrorResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: {
      code,
      message,
      data,
    },
  };
}

// Success response creator
function createSuccessResponse<T>(id: JSONRPCId, result: T): JSONRPCSuccessResponse {
  return {
    jsonrpc: '2.0',
    id,
    result,
  };
}

// Handler for initialize method
const initializeHandler: RequestHandler<MCPInitializeParams, MCPInitializeResult> = (
  params,
  { id }
) => {
  // Store client info for potential future use
  serverState.clientInfo = params.clientInfo;
  serverState.protocolVersion = params.protocolVersion ?? null;
  serverState.phase = MCPLifecyclePhase.Running;

  return {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: SERVER_CAPABILITIES,
    serverInfo: SERVER_INFO,
  };
};

// Handler for tools/list method
const toolsListHandler: RequestHandler<void, MCPToolsListResult> = (
  _params,
  { id }
) => {
  return {
    tools: TOOLS,
  };
};

// Handler for tools/call method
const toolsCallHandler: RequestHandler<{ name: string; arguments?: Record<string, unknown> }, MCPToolsCallResult> = (
  params,
  { id }
) => {
  const { name, arguments: args = {} } = params;

  // Find the tool
  const tool = TOOLS.find((t) => t.name === name);

  if (!tool) {
    throw {
      code: -32601,
      message: `Tool not found: ${name}`,
    };
  }

  // Execute the tool
  switch (name) {
    case 'calculator':
      return executeCalculator(args);
    case 'cosmo':
      return executeCosmo(args);
    default:
      // This should never happen since we check tool existence above
      throw {
        code: -32601,
        message: `Tool handler not implemented: ${name}`,
      };
  }
};

// ============================================================================
// Handler Map (for clean routing)
// ============================================================================

type HandlerMap = {
  [method: string]: RequestHandler;
};

const REQUEST_HANDLERS: HandlerMap = {
  initialize: initializeHandler as RequestHandler,
  'tools/list': toolsListHandler as RequestHandler,
  'tools/call': toolsCallHandler as RequestHandler,
};

// ============================================================================
// Notification Handlers
// ============================================================================

type NotificationHandler = (params?: Record<string, unknown>) => void;

const NOTIFICATION_HANDLERS: Record<string, NotificationHandler> = {
  'notifications/initialized': () => {
    // Client has sent initialized notification
    // Server is now fully initialized and ready
    console.log('[MCP] Client initialized notification received');
  },
};

// ============================================================================
// Main Server Instance
// ============================================================================

let serverState = createInitialState();

export const mcpServer = {
  // Get current server state
  getState(): Readonly<MCPServerState> {
    return serverState;
  },

  // Reset server state (useful for testing)
  reset(): void {
    serverState = createInitialState();
  },

  // Process a JSON-RPC request and return response (or null for notifications)
  processRequest(request: unknown): JSONRPCSuccessResponse | JSONRPCErrorResponse | null {
    // Validate JSON-RPC request
    if (!isJSONRPCRequest(request)) {
      return createErrorResponse(
        null,
        JSONRPCErrorCode.InvalidRequest,
        'Invalid JSON-RPC request: missing jsonrpc or method'
      );
    }

    const { id } = request;
    const method = request.method;
    const params = request.params ?? {};

    console.log(`[MCP] Received request: ${method} with params:`, params);
    console.log(`[MCP] Current phase: ${serverState.phase}`);

    // Validate id
    if (!isValidId(id)) {
      return createErrorResponse(
        null,
        JSONRPCErrorCode.InvalidRequest,
        'Invalid id: must be string, number, or null'
      );
    }

    // Check if it's a notification (no id)
    const isNotification = id === null;

    // Handle notifications separately
    if (isNotification) {
      const notificationHandler = NOTIFICATION_HANDLERS[method];
      if (notificationHandler) {
        notificationHandler(params);
      }
      // Notifications don't return a response
      return null;
    }

    // Check for initialize method - required before other methods
    if (method !== 'initialize' && serverState.phase === MCPLifecyclePhase.Initializing) {
      return createErrorResponse(
        id,
        MCPErrorCode.InvalidRequest,
        'Server not initialized: call initialize first'
      );
    }

    // Find and execute handler
    const handler = REQUEST_HANDLERS[method];

    if (!handler) {
      return createErrorResponse(
        id,
        JSONRPCErrorCode.MethodNotFound,
        `Method not found: ${method}`
      );
    }

    try {
      // Execute handler with params
      const result = handler(params, { id });
      return createSuccessResponse(id, result);
    } catch (error) {
      // Handle known errors thrown by handlers
      if (error && typeof error === 'object' && 'code' in error && 'message' in error) {
        const err = error as { code: number; message: string };
        return createErrorResponse(id, err.code, err.message);
      }
      // Handle unexpected errors
      return createErrorResponse(
        id,
        JSONRPCErrorCode.InternalError,
        `Internal error: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  },

  // Get server info (for GET requests)
  getServerInfo() {
    const info = getServerInfo();
    return {
      ...info,
      status: serverState.phase,
    };
  },

  // Register a new tool (for extensibility)
  registerTool(tool: MCPTool): void {
    TOOLS.push(tool);
  },
};

// Export tools for direct access if needed
export { TOOLS, SERVER_INFO, SERVER_CAPABILITIES, PROTOCOL_VERSION };
