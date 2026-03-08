// ============================================================================
// MCP Server Configuration
// ============================================================================

// Server configuration - uses environment variables with defaults for development

export const config = {
  // MCP Server Info
  server: {
    name: process.env.MCP_SERVER_NAME || 'MCP Calculator Server',
    version: process.env.MCP_SERVER_VERSION || '1.0.0',
    description: process.env.MCP_SERVER_DESCRIPTION || 'A calculator tool powered by Model Context Protocol',
    protocolVersion: process.env.MCP_PROTOCOL_VERSION || '2024-11-05',
  },

  // Server Capabilities
  capabilities: {
    tools: {
      listChanged: process.env.MCP_TOOLS_LIST_CHANGED === 'true',
    },
    resources: {
      readonly: process.env.MCP_RESOURCES_READONLY !== 'false',
    },
    prompts: {
      readonly: process.env.MCP_PROMPTS_READONLY !== 'false',
    },
  },

  // OpenAI API Configuration (for future use with real LLM)
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  },

  // Feature flags
  features: {
    enableRealLLM: process.env.ENABLE_REAL_LLM === 'true',
    enableStreaming: process.env.ENABLE_STREAMING !== 'false',
  },
} as const;

// Type for config
export type Config = typeof config;

// Helper to check if real LLM is enabled
export function isRealLLMEnabled(): boolean {
  return config.features.enableRealLLM && !!config.openai.apiKey;
}

// Helper to get server info (for API responses)
export function getServerInfo() {
  return {
    name: config.server.name,
    version: config.server.version,
    description: config.server.description,
    protocolVersion: config.server.protocolVersion,
    capabilities: config.capabilities,
  };
}
