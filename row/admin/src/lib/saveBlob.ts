/** Saves a downloaded file in the browser. */
export function saveBlob(blob: Blob, name: string): void {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.URL.revokeObjectURL(url);
}
