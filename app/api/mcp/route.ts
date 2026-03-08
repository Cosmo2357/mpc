// ============================================================================
// MCP Server Route Handler
// ============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { mcpServer } from './server';
import { isJSONRPCRequest, JSONRPCErrorCode, MCPLifecyclePhase } from './types';

// ============================================================================
// POST handler - Process MCP requests
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate JSON-RPC request structure
    if (!isJSONRPCRequest(body)) {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: null,
          error: {
            code: JSONRPCErrorCode.InvalidRequest,
            message: 'Invalid JSON-RPC request: must include jsonrpc: "2.0" and method',
          },
        },
        { status: 400 }
      );
    }

    // Auto-initialize if not yet initialized (HTTP is stateless)
    const state = mcpServer.getState()
    if (state.phase === MCPLifecyclePhase.Initializing && body.method !== 'initialize') {
      mcpServer.processRequest({
        jsonrpc: '2.0',
        id: 0,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          clientInfo: { name: 'web-client', version: '1.0.0' },
          capabilities: {},
        },
      })
    }

    // Process the request through MCP server
    const response = mcpServer.processRequest(body);

    // Notifications don't return a response
    if (response === null) {
      return new NextResponse(null, { status: 204 });
    }

    return NextResponse.json(response);
  } catch (error) {
    // Handle JSON parse errors
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: null,
          error: {
            code: JSONRPCErrorCode.ParseError,
            message: 'Parse error: invalid JSON',
          },
        },
        { status: 400 }
      );
    }

    // Unexpected errors
    console.error('[MCP] Unexpected error:', error);
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: JSONRPCErrorCode.InternalError,
          message: 'Internal server error',
        },
      },
      { status: 500 }
    );
  }
}

// ============================================================================
// GET handler - Return server info
// ============================================================================

export async function GET() {
  const serverInfo = mcpServer.getServerInfo();

  return NextResponse.json({
    ...serverInfo,
    endpoints: {
      POST: '/api/mcp',
      GET: '/api/mcp',
    },
    availableMethods: [
      'initialize',
      'tools/list',
      'tools/call',
    ],
    notifications: [
      'notifications/initialized',
    ],
  });
}
