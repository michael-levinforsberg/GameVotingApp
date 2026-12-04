import { toBlob } from "html-to-image";

/**
 * Phones and tablets get the system share sheet. Desktop browsers (Windows
 * included, even where they support Web Share) save the image as a file.
 */
export function prefersShareSheet(): boolean {
  const ua = navigator.userAgent;
  const isPhoneOrTablet = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isIPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return isPhoneOrTablet || isIPadOS;
}

export async function renderImage(node: HTMLElement): Promise<Blob> {
  const blob = await toBlob(node, {
    pixelRatio: 2,
    filter: (element) =>
      !(element instanceof HTMLElement && "shareExclude" in element.dataset),
  });
  if (!blob) throw new Error("render-failed");
  return blob;
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type ShareOutcome = "shared" | "saved" | "cancelled";

export async function shareImage(blob: Blob, fileName: string): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: "image/png" });

  if (prefersShareSheet() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "cancelled";
      }
      // Fall back to saving the file, e.g. when the browser refused the share.
    }
  }

  download(file);
  return "saved";
}
