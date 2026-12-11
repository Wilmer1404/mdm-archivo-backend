/**
 * Normaliza y sanitiza el texto extraído por Tika/Tesseract:
 * - Elimina bytes nulos (\u0000) que PostgreSQL rechaza en columnas TEXT
 * - Normaliza saltos de línea CRLF/CR a LF
 * - Colapsa espacios repetidos y líneas vacías excesivas
 * - Siempre devuelve string (nunca null/undefined)
 */
export function sanitizeExtractedText(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }

  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
