/** Findet den Link auch in geteiltem Text wie "Schau mal: https://..." */
export function findUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[).,;!]+$/, "");
  if (m) return m;
  const bare = text.trim();
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(bare) ? `https://${bare}` : null;
}

export const isInstagram = (url: string) => /^https?:\/\/([\w-]+\.)*(instagram\.com|instagr\.am)(\/|$|\?)/i.test(url);

/** Link zum Beitrag ohne die angehängten Kennungen, mit denen Instagram das Teilen verfolgt */
export function instagramUrl(text: string): string | null {
  const url = findUrl(text);
  return url && isInstagram(url) ? url.replace(/[?#].*$/, "") : null;
}
