import { LsmMcpServer, type JsonRpcRequest } from "../mcp/server.js";

export async function runMcpStdioServer(
  rootDir = process.env.LSM_ROOT_DIR ?? process.cwd()
): Promise<void> {
  const server = new LsmMcpServer(rootDir);
  let buffer = Buffer.alloc(0);

  const drainBuffer = async (): Promise<void> => {
    while (true) {
      const headerEnd = buffer.indexOf("\r\n\r\n");
      if (headerEnd < 0) {
        return;
      }

      const headerText = buffer.subarray(0, headerEnd).toString("utf8");
      const contentLength = parseContentLength(headerText);

      if (contentLength === null) {
        process.stderr.write("收到无效的 MCP 头部，已忽略。\n");
        buffer = Buffer.alloc(0);
        return;
      }

      const bodyStart = headerEnd + 4;
      const bodyEnd = bodyStart + contentLength;

      if (buffer.length < bodyEnd) {
        return;
      }

      const body = buffer.subarray(bodyStart, bodyEnd).toString("utf8");
      buffer = buffer.subarray(bodyEnd);

      let request: JsonRpcRequest;
      try {
        request = JSON.parse(body) as JsonRpcRequest;
      } catch {
        writeMessage({
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32700,
            message: "无效的 JSON。"
          }
        });
        continue;
      }

      const response = await server.handleRequest(request);
      if (response) {
        writeMessage(response);
      }
    }
  };

  return await new Promise<void>((resolve) => {
    process.stdin.on("data", (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      void drainBuffer();
    });

    process.stdin.on("end", () => {
      server.close();
      resolve();
    });

    const close = () => {
      server.close();
      resolve();
    };

    process.on("SIGINT", close);
    process.on("SIGTERM", close);
  });
}

function parseContentLength(headers: string): number | null {
  for (const line of headers.split("\r\n")) {
    const [key, value] = line.split(":");
    if (key?.toLowerCase() === "content-length") {
      const parsed = Number(value?.trim());
      return Number.isFinite(parsed) ? parsed : null;
    }
  }

  return null;
}

function writeMessage(payload: unknown): void {
  const body = JSON.stringify(payload);
  process.stdout.write(
    `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`
  );
}
