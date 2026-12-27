export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export type MailAttachment = { name: string; contentType: string; content: string };

export function attachmentError(files: readonly File[]): string | null {
  if (files.length > 20) return "Přiložte nejvýše 20 souborů.";
  if (files.reduce((total, file) => total + file.size, 0) > MAX_ATTACHMENT_BYTES)
    return "Přílohy mohou mít dohromady nejvýše 10 MB.";
  if (
    files.some(
      (file) =>
        !/\.(pdf|jpe?g|png)$/i.test(file.name) || !file.size || /[\r\n\0/\\]/.test(file.name),
    )
  )
    return "Vyberte neprázdný soubor PDF, JPG nebo PNG.";
  return null;
}

export async function encodeAttachments(files: readonly File[]): Promise<MailAttachment[]> {
  return Promise.all(
    files.map(
      (file) =>
        new Promise<MailAttachment>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () =>
            reject(new Error("Přílohu se nepodařilo přečíst. Vyberte ji znovu."));
          reader.onload = () =>
            resolve({
              name: file.name,
              contentType: /\.pdf$/i.test(file.name)
                ? "application/pdf"
                : /\.png$/i.test(file.name)
                  ? "image/png"
                  : "image/jpeg",
              content: String(reader.result).split(",")[1],
            });
          reader.readAsDataURL(file);
        }),
    ),
  );
}
