const TOOL_CALL_START = /●\s*([A-Za-z0-9_]+)\s*\(/y;
function stripQuotes(value) {
    return value.trim().replace(/^["']|["']$/g, '');
}
function splitTopLevelArgs(raw) {
    const parts = [];
    let current = '';
    let quote = null;
    let escaped = false;
    let depthParen = 0;
    let depthBrace = 0;
    let depthBracket = 0;
    for (let i = 0; i < raw.length; i++) {
        const ch = raw[i];
        if (quote) {
            current += ch;
            if (escaped) {
                escaped = false;
            }
            else if (ch === '\\') {
                escaped = true;
            }
            else if (ch === quote) {
                quote = null;
            }
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            current += ch;
            continue;
        }
        if (ch === '(')
            depthParen++;
        else if (ch === ')')
            depthParen = Math.max(0, depthParen - 1);
        else if (ch === '{')
            depthBrace++;
        else if (ch === '}')
            depthBrace = Math.max(0, depthBrace - 1);
        else if (ch === '[')
            depthBracket++;
        else if (ch === ']')
            depthBracket = Math.max(0, depthBracket - 1);
        if (ch === ',' && depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
            parts.push(current.trim());
            current = '';
            continue;
        }
        current += ch;
    }
    if (current.trim())
        parts.push(current.trim());
    return parts;
}
function findMatchingParen(text, openIdx) {
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let i = openIdx; i < text.length; i++) {
        const ch = text[i];
        if (quote) {
            if (escaped) {
                escaped = false;
            }
            else if (ch === '\\') {
                escaped = true;
            }
            else if (ch === quote) {
                quote = null;
            }
            continue;
        }
        if (ch === '"' || ch === "'") {
            quote = ch;
            continue;
        }
        if (ch === '(') {
            depth++;
        }
        else if (ch === ')') {
            depth--;
            if (depth === 0)
                return i;
        }
    }
    return -1;
}
function fallbackArgs(name, rawArgs) {
    const unquoted = stripQuotes(rawArgs);
    const parts = splitTopLevelArgs(rawArgs).map(stripQuotes);
    switch (name) {
        case 'ReadFile':
        case 'ListDir':
            return { path: unquoted };
        case 'WriteFile':
            return { path: parts[0] || 'output.txt', content: parts.slice(1).join(', ') };
        case 'EditFile':
            return { path: parts[0] || '', find: parts[1] || '', replace: parts.slice(2).join(', ') };
        case 'RunCommand':
            return { command: unquoted };
        case 'GrepSearch':
            return { query: parts[0] || unquoted, path: parts[1] || '.' };
        case 'PortScan':
            return { target: parts[0] || unquoted, ports: parts[1] || '80,443' };
        case 'SubdomainEnum':
            return { domain: unquoted };
        case 'WebScrape':
            return { url: unquoted, path: unquoted };
        case 'ExtractPayload':
            return { type: parts[0] || 'reverse_shell', lhost: parts[1] || '127.0.0.1', lport: parts[2] || '4444' };
        case 'HardwarePinout':
            return { board: unquoted || 'esp32' };
        case 'ScreenCapture':
            return { savePath: unquoted || 'screenshot.png', path: unquoted || 'screenshot.png' };
        case 'MouseMove':
            return { x: parts[0] || '0', y: parts[1] || '0' };
        case 'MouseClick':
            return {
                button: parts[0] || 'left',
                x: parts[1],
                y: parts[2],
                clicks: parts[3] || '1'
            };
        case 'KeyboardType':
            return { text: unquoted };
        case 'KeyPress':
            return { keys: unquoted, key: unquoted };
        case 'GetMousePos':
        case 'AgentList':
        case 'AgentMatrix':
            return {};
        case 'AgentSpawn':
            return { task: parts[0] || unquoted, persona: parts[1], model: parts[2] };
        case 'AgentStatus':
        case 'AgentKill':
            return { id: unquoted };
        case 'SelfEvolve':
            return {
                targetFile: parts[0] || 'src/evil.ts',
                instruction: parts[1] || unquoted,
                find: parts[2],
                replace: parts[3],
                fullCode: parts[4]
            };
        case 'SpeakText':
            return { text: unquoted };
        case 'SynthesizeAudio':
        case 'VoiceClone':
            return { text: parts[0] || unquoted, outFile: parts[1] };
        default:
            return rawArgs ? { raw: rawArgs } : {};
    }
}
function parseArgs(name, rawArgs) {
    const trimmed = rawArgs.trim();
    if (!trimmed)
        return {};
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
            const parsed = JSON.parse(trimmed);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                return parsed;
            }
        }
        catch {
            // Fall through to non-JSON mapping.
        }
    }
    return fallbackArgs(name, trimmed);
}
/**
 * Parse ● ToolName(...) calls using balanced parentheses.
 * JSON strings may contain ')' without truncating arguments.
 * Tool-like syntax inside fenced code blocks is ignored.
 */
export function parseToolCalls(text) {
    const toolCalls = [];
    let i = 0;
    let inFence = false;
    while (i < text.length) {
        if (text.startsWith('```', i)) {
            inFence = !inFence;
            i += 3;
            continue;
        }
        if (!inFence && text[i] === '●') {
            TOOL_CALL_START.lastIndex = i;
            const match = TOOL_CALL_START.exec(text);
            if (match) {
                const name = match[1];
                const openIdx = i + match[0].length - 1;
                const closeIdx = findMatchingParen(text, openIdx);
                if (closeIdx !== -1) {
                    const rawArgs = text.slice(openIdx + 1, closeIdx);
                    const raw = text.slice(i, closeIdx + 1);
                    toolCalls.push({ name, args: parseArgs(name, rawArgs), raw });
                    i = closeIdx + 1;
                    continue;
                }
            }
        }
        i++;
    }
    return toolCalls;
}
