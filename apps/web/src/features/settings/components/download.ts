/** Saves a blob to the device as a file, through a temporary link (no app data is read). */
export function downloadBlob(blob: Blob, fileName: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  doc.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the URL goes.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** coffee-export-YYYY-MM-DD.json, as the wave 2 brief names it ('coffee-export' is the data layer's format name). */
export function exportFileName(today: string): string {
  return `coffee-export-${today}.json`;
}
