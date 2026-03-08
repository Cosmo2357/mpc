// ============================================================================
// MCP Types - JSON-RPC 2.0 and Model Context Protocol types
// ============================================================================

// JSON-RPC 2.0 Base Types
export type JSONRPCVersion = '2.0';
export type JSONRPCId = string | number | null;

// JSON-RPC Request (can be notification if id is null)
export interface JSONRPCRequest {
  jsonrpc: JSONRPCVersion;
  id: JSONRPCId;
  method: string;
  params?: Record<string, unknown>;
}

// JSON-RPC Response
export interface JSONRPCResponse {
  jsonrpc: JSONRPCVersion;
  id: JSONRPCId;
}

// Success Response
export interface JSONRPCSuccessResponse extends JSONRPCResponse {
  result: unknown;
}

// Error Response
export interface JSONRPCErrorResponse extends JSONRPCResponse {
  error: JSONRPCError;
}

// JSON-RPC Error Object
export interface JSONRPCError {
  code: JSONRPCErrorCode;
  message: string;
  data?: unknown;
}

// JSON-RPC 2.0 Error Codes
export enum JSONRPCErrorCode {
  ParseError = -32700,
  InvalidRequest = -32600,
  MethodNotFound = -32601,
  InvalidParams = -32602,
  InternalError = -32603,
  // Server errors (-32000 to -32099)
  ServerError = -32000,
}

// MCP-specific Error Codes (extends JSON-RPC)
export enum MCPErrorCode {
  Cancelled = -32800,
  Timeout = -32801,
  InvalidRequest = -32802,
  ResourceNotFound = -32803,
}

// ============================================================================
// MCP Protocol Types
// ============================================================================

// Server Capabilities
export interface MCPServerCapabilities {
  tools?: MCToolsCapability;
  resources?: MCPCapability;
  prompts?: MCPCapability;
}

export interface MCPCapability {
  readonly?: boolean;
}

export interface MCToolsCapability {
  listChanged?: boolean;
}

// Initialize Request Parameters
export interface MCPInitializeParams {
  protocolVersion?: string;
  capabilities: MCPServerCapabilities;
  clientInfo: MCPClientInfo;
}

export interface MCPClientInfo {
  name: string;
  version: string;
}

// Initialize Result
export interface MCPInitializeResult {
  protocolVersion: string;
  capabilities: MCPServerCapabilities;
  serverInfo: MCPServerInfo;
}

export interface MCPServerInfo {
  name: string;
  version: string;
  description?: string;
}

// ============================================================================
// MCP Tools
// ============================================================================

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: MCPJSONSchema;
}

export interface MCPJSONSchema {
  type: string;
  properties?: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
  items?: unknown;
  enum?: unknown[];
}

export interface MCPToolsListParams {
  // Reserved for future use (e.g., pagination)
}

export interface MCPToolsListResult {
  tools: MCPTool[];
}

export interface MCPToolsCallParams {
  name: string;
  arguments?: Record<string, unknown>;
}

export interface MCPToolsCallResult {
  content: MCPContent[];
  isError?: boolean;
}

export interface MCPContent {
  type: 'text' | 'image' | 'resource';
  text?: string;
  data?: string;
  mimeType?: string;
  uri?: string;
}

// ============================================================================
// MCP Notifications
// ============================================================================

export interface MCPNotification {
  jsonrpc: JSONRPCVersion;
  method: string;
  params?: Record<string, unknown>;
}

// ============================================================================
// MCP Lifecycle Types
// ============================================================================

export enum MCPLifecyclePhase {
  Initializing = 'initializing',
  Running = 'running',
  ShuttingDown = 'shutting_down',
}

// ============================================================================
// Request Context (for handler injection)
// ============================================================================

export interface MCPRequestContext {
  request: JSONRPCRequest;
  id: JSONRPCId;
}

// Type guard functions
export function isJSONRPCRequest(obj: unknown): obj is JSONRPCRequest {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    (obj as JSONRPCRequest).jsonrpc === '2.0' &&
    typeof (obj as JSONRPCRequest).method === 'string'
  );
}

export function isNotification(request: JSONRPCRequest): boolean {
  return request.id === null;
}

export function isValidId(id: unknown): id is JSONRPCId {
  return id === null || typeof id === 'string' || typeof id === 'number';
}
