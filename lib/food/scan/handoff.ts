// Hands the text typed on Add food to the scan screen without putting it in the URL
// (URLs end up in history and request logs). Read once, then removed.
const KEY = "health:food-scan-text";

export function handOffScanText(text: string): void {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // Storage blocked: the scan screen just opens with an empty text box.
  }
}

export function takeScanText(): string {
  try {
    const text = sessionStorage.getItem(KEY) ?? "";
    sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return "";
  }
}
