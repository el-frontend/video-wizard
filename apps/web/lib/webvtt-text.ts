const textEscapes: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
};

export function escapeWebVttText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function decodeWebVttText(text: string): string {
  return text.replace(/&(?:amp|lt|gt);/g, (escape) => textEscapes[escape] ?? escape);
}
