// @vitest-environment happy-dom
import { render } from "preact";
import { act } from "preact/test-utils";
import { expect, it, vi } from "vitest";
import { Attachments } from "../src/dashboard/components/report/Attachments";
import { createReportApi } from "../src/dashboard/reportApi";

it("shows the upload status returned for each listed draft file without another request", async () => {
  const value = [
    { id: "1", name: "done.txt", uploadStatus: "completed" },
    { id: "2", name: "pending.txt", uploadStatus: "inProgress" },
    { id: "3", name: "failed.txt", uploadStatus: "failed" },
    { id: "4", name: "older.txt" },
    { id: "5", name: "unknown.txt", uploadStatus: "unrecognized" },
  ];
  const fetch = vi.fn(async () => new Response(JSON.stringify({ value })));
  const api = createReportApi({ fetch, token: async () => "test" });
  const host = document.createElement("div");
  const onCount = vi.fn();
  try {
    act(() => render(<Attachments api={api} reportNumber="VULN-9" onCount={onCount} />, host));
    await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
    const rows = [...host.querySelectorAll(".flist li")];
    expect(rows.map((row) => [row.querySelector(".flist__name")?.textContent, row.querySelector(".flist__state")?.textContent])).toEqual([
      ["done.txt", "Attachment uploaded"],
      ["pending.txt", "Upload in progress"],
      ["failed.txt", "Upload failed"],
      ["older.txt", "Attachment"],
      ["unknown.txt", "Attachment"],
    ]);
    expect(onCount).toHaveBeenCalledWith(value.length);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    render(null, host);
  }
});
