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

async function imagesReady(node: HTMLElement): Promise<void> {
  await Promise.all(
    Array.from(node.querySelectorAll("img"), (img) =>
      img.decode().catch(() => undefined),
    ),
  );
}

export async function renderImage(node: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  await imagesReady(node);

  const options = {
    pixelRatio: 2,
    filter: (element: Node) =>
      !(element instanceof HTMLElement && "shareExclude" in element.dataset),
  };

  // Safari/WebKit leaves <img> inside the SVG snapshot blank on the first
  // draw because it hasn't decoded them yet. A throwaway first render warms
  // that up so the second one includes the polaroid photos.
  await toBlob(node, options).catch(() => null);
  const blob = await toBlob(node, options);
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
