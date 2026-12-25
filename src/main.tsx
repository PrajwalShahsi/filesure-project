import { BookOpenText, FileJson, FolderOpen, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { buildStory, type Story } from "./story.ts";
import { Report } from "./Report.tsx";
import { Dialog } from "./Dialog.tsx";
import "./base.css";
import "./report.css";
import "./charts.css";

/** Distinguish invalid JSON from a well-formed file with unusable fields. */
function parse(text: string) {
  try {
    return buildStory(JSON.parse(text));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("This file isn’t valid JSON. Check the syntax and try again.");
    throw error;
  }
}

/** Load the local fixture or a user-selected file. Never transmit uploaded data. */
function App() {
  const [story, setStory] = useState<Story>();
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  /** Keep the latest request authoritative, including a replacement during initial load. */
  const load = useCallback(async (file?: File) => {
    const id = ++request.current;
    setError("");
    setOpen(false);
    setStory(undefined);
    setSource(file?.name ?? "");
    try {
      if (file && file.size > 10_000_000) throw new Error("This file is over 10 MB. Choose a smaller JSON file.");
      const response = file ?? (await fetch("./filings.json"));
      if (response instanceof Response && !response.ok)
        throw new Error("Couldn’t load the sample filings. Try again or open a local JSON file.");
      const data = parse(await response.text());
      if (request.current !== id) return;
      setStory(data);
      document.title = `${data.input.company.slice(0, 120)} · FileSure`;
    } catch (reason) {
      if (request.current !== id) return;
      setError(reason instanceof Error ? reason.message : "Couldn’t read the filings.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const choose = () => picker.current?.click();
  const empty = story && !story.rows.length;
  let summary = error;
  if (empty) {
    const reasons = story.findings.filter((item) => item.kind === "review");
    summary = story.input.filings.length
      ? `No usable filings after validation. ${reasons.map((item) => `${item.title}. ${item.detail}`).join(" ")}`
      : "This file contains no filings. Choose a file with at least one record.";
  }

  return (
    <>
      <header className="site-head">
        <div className="wrap bar">
          <div className="brand">
            <img src="./mark.svg" alt="" width="34" height="34" />
            FileSure
          </div>
          <div className="actions">
            <button type="button" className="outline" onClick={() => setOpen(true)}>
              <FileJson /> Source data
            </button>
          </div>
        </div>
      </header>
      <input
        hidden
        ref={picker}
        type="file"
        accept=".json,application/json"
        aria-label="Open JSON file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void load(file);
          e.target.value = "";
        }}
      />
      {story && !empty ? (
        <Report key={request.current} story={story} sample={!source} />
      ) : (
        <main className="empty wrap">
          <BookOpenText size={36} />
          <h1>{error ? "Couldn’t read this file" : empty ? "No filings to show" : "Reading filings…"}</h1>
          {summary && (
            <>
              <p role="alert">{summary}</p>
              <div className="button-row">
                <button type="button" className="primary" onClick={choose}>
                  Open JSON file
                </button>
                <button type="button" className="outline" onClick={() => load()}>
                  {source ? "Restore sample" : "Retry"}
                </button>
              </div>
            </>
          )}
        </main>
      )}
      {open && (
        <Dialog title="Source data" close={() => setOpen(false)}>
          <h3>{source || "filings.json"}</h3>
          {story && (
            <p>
              {story.input.filings.length} source rows · {story.rows.length} unique, usable filings
            </p>
          )}
          {story?.input.note && <p>{story.input.note}</p>}
          {!source && (
            <a className="text-link" href="./filings.json" download="filings.json">
              Download original JSON
            </a>
          )}
          <hr />
          <h3>Open another company</h3>
          <p>Use the same JSON format as the sample. Files up to 10 MB are read only in this tab.</p>
          <div className="button-row">
            <button className="primary" type="button" onClick={choose}>
              <FolderOpen />
              Open JSON file
            </button>
            {source && (
              <button className="outline" type="button" onClick={() => load()}>
                <RotateCcw />
                Restore sample
              </button>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
