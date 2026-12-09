// Document verification for graduates, employees and members preparing (docs/membership-policy.md).
// Shared by the upload form and the server. The limits match the verification-documents bucket
// and the verification_documents table in supabase/schema.sql.
export const documentBucket = "verification-documents";
export const documentMaxBytes = 4 * 1024 * 1024;
export const documentMaxLabel = "4MB";
export const documentAccept = ".pdf,.jpg,.jpeg,.png";
export const rejectReasonMaxLength = 300;

export type DocumentType = "application/pdf" | "image/jpeg" | "image/png";

export const documentExtension: Record<DocumentType, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png"
};

// The file's real type, read from its first bytes. Browsers guess a type from the file name,
// so a renamed file (say a .exe called document.pdf) is refused here.
export function documentTypeOf(bytes: Uint8Array): DocumentType | null {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (startsWith(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf"; // "%PDF-"
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (startsWith(0xff, 0xd8, 0xff)) return "image/jpeg";
  return null;
}
