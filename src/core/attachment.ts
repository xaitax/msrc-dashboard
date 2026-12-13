/** A file can be listed by MSRC before the upload finishes. */
export function attachmentLabel(status: unknown, fallback = "Attachment"): string {
  switch (status) {
    case "completed": return "Attachment uploaded";
    case "failed": return "Upload failed";
    case "inProgress": return "Upload in progress";
    default: return fallback;
  }
}
