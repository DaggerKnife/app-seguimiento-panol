/**
 * Codificación y decodificación de código de conexión rápida (1 toque)
 * para vincular nuevos dispositivos con el mismo Google Sheet sin tipear URL ni Token.
 */

const CONNECTION_CODE_PREFIX = 'MIPANOL1:';

interface ConnectionPayload {
  u: string;
  t: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeConnectionCode(scriptUrl: string, apiToken: string): string {
  const payload: ConnectionPayload = {
    u: scriptUrl.trim(),
    t: apiToken.trim(),
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${CONNECTION_CODE_PREFIX}${bytesToBase64Url(bytes)}`;
}

export function decodeConnectionCode(
  rawInput: string
): { scriptUrl: string; apiToken: string } | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Permite pegar solo el código o el mensaje completo compartido por WhatsApp
  const match = trimmed.match(/MIPANOL1:([A-Za-z0-9_-]+)/);
  if (!match) return null;

  try {
    const bytes = base64UrlToBytes(match[1]);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<ConnectionPayload>;
    const scriptUrl = String(parsed.u || '').trim();
    const apiToken = String(parsed.t || '').trim();

    if (!scriptUrl || !apiToken) return null;
    if (!/^https?:\/\//i.test(scriptUrl)) return null;

    return { scriptUrl, apiToken };
  } catch {
    return null;
  }
}

export function buildConnectionInviteMessage(scriptUrl: string, apiToken: string): string {
  const code = encodeConnectionCode(scriptUrl, apiToken);
  return [
    'Conéctate a *Mi Pañol*:',
    '1. Abre la app y toca "Conectar Google Sheet antes de entrar".',
    '2. Pega este código en "Código de conexión rápida" y presiona Conectar.',
    '3. Inicia sesión con tu usuario y contraseña.',
    '',
    code,
  ].join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abajo para WebViews Android sin permiso directo
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
