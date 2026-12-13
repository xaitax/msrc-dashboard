const paths = {
  back: "M20 12H4m6-6-6 6 6 6",
  previous: "m15 6-6 6 6 6",
  next: "m9 6 6 6-6 6",
  down: "M12 4v16m-6-6 6 6 6-6",
  external: "M13 5h6v6m0-6-9 9M19 13v6H5V5h6",
  reply: "m10 6-6 6 6 6m-6-6h9a6 6 0 0 1 6 6v1",
  message: "M20 6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14l4-4h10a2 2 0 0 0 2-2V6ZM8 9h8m-8 3h5",
  status: "M5 7h14m-4-4 4 4-4 4M19 17H5m4-4-4 4 4 4",
  file: "M8 13l6-6a2.2 2.2 0 1 1 3.1 3.1l-8 8a4 4 0 1 1-5.7-5.7l9-9",
  award: "M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8",
  points: "M5 19v-5m7 5V5m7 14v-9",
  recognition: "M8 14a6 6 0 1 1 8 0l1 7-5-3-5 3z",
  clock: "M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  calendar: "M4 6h16v14H4zM8 4v4m8-4v4M4 11h16",
  flag: "M5 21V4h12l-2.5 4 2.5 4H5",
  report: "M6 3h8l4 4v14H6zM14 3v5h4m-9 4h6m-6 4h6",
  code: "m8 6-5 6 5 6m8-12 5 6-5 6m-3-15-2 18",
  chevron: "m6 9 6 6 6-6",
  check: "m5 12 4 4L19 6",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9ZM10 20a2.2 2.2 0 0 0 4 0",
  info: "M12 16v-4m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2",
  verified: "M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5zM8.5 11.5 11 14l4.5-5",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-5.5 5-5.5 15 0 20 5.5-5 5.5-15 0-20Z",
  link: "m10 14 4-4m-5 1-2 2a4.24 4.24 0 0 0 6 6l2-2M9 7l2-2a4.24 4.24 0 0 1 6 6l-2 2",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  refresh: "M20 5v6h-6M4 19v-6h6M4.5 9a8 8 0 0 1 13.2-2.6L20 11M4 13l2.3 4.6A8 8 0 0 0 19.5 15",
  display: "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM12 17v4m-4 0h8",
} as const;

export function CaseIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg class="case-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
