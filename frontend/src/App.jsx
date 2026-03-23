import { useState, useEffect, useCallback } from "react";
import styles from "./App.module.css";

/* ─── API helpers ─────────────────────────────────────────────── */
const api = (path, opts = {}) =>
  fetch(`/api${path}`, opts).then(async (r) => {
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || r.statusText);
    return data;
  });

/* ─── Status badge ────────────────────────────────────────────── */
function StatusDot({ ok }) {
  return (
    <span className={`${styles.dot} ${ok ? styles.dotOk : styles.dotErr}`} />
  );
}

/* ─── Section wrapper ─────────────────────────────────────────── */
function Panel({ title, tag, children }) {
  return (
    <section className={styles.panel}>
      <header className={styles.panelHeader}>
        <span className={styles.panelTag}>{tag}</span>
        <h2 className={styles.panelTitle}>{title}</h2>
      </header>
      <div className={styles.panelBody}>{children}</div>
    </section>
  );
}

/* ─── Toast notification ──────────────────────────────────────── */
function Toast({ msg, type, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className={`${styles.toast} ${styles[`toast_${type}`]}`}>
      <span className={styles.toastIcon}>{type === "ok" ? "✓" : "✗"}</span>
      {msg}
    </div>
  );
}

/* ─── Main App ────────────────────────────────────────────────── */
export default function App() {
  const [health, setHealth] = useState(null);
  const [metaList, setMetaList] = useState([]);
  const [metaForm, setMetaForm] = useState({ title: "", description: "", filePath: "" });
  const [fileInput, setFileInput] = useState(null);
  const [fileName, setFileName] = useState("");
  const [uploadedName, setUploadedName] = useState("");
  const [loading, setLoading] = useState({});
  const [toast, setToast] = useState(null);

  const notify = (msg, type = "ok") => setToast({ msg, type });

  /* Health */
  const checkHealth = useCallback(async () => {
    try {
      const d = await api("/health");
      setHealth(d.status === "ok");
    } catch {
      setHealth(false);
    }
  }, []);

  /* Metadata */
  const fetchMeta = useCallback(async () => {
    try {
      const d = await api("/metadata");
      setMetaList(d);
    } catch (e) {
      notify(e.message, "err");
    }
  }, []);

  useEffect(() => {
    checkHealth();
    fetchMeta();
  }, [checkHealth, fetchMeta]);

  async function submitMeta(e) {
    e.preventDefault();
    setLoading((l) => ({ ...l, meta: true }));
    try {
      await api("/metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(metaForm),
      });
      setMetaForm({ title: "", description: "", filePath: "" });
      await fetchMeta();
      notify("Metadata stored");
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setLoading((l) => ({ ...l, meta: false }));
    }
  }

  /* File upload */
  async function submitUpload(e) {
    e.preventDefault();
    if (!fileInput) return notify("Select a file first", "err");
    setLoading((l) => ({ ...l, upload: true }));
    try {
      const fd = new FormData();
      fd.append("file", fileInput);
      const d = await fetch("/api/upload-file", { method: "POST", body: fd }).then(
        async (r) => {
          const j = await r.json();
          if (!r.ok) throw new Error(j.error);
          return j;
        }
      );
      setUploadedName(d.objectName);
      notify(`Uploaded: ${d.objectName}`);
    } catch (err) {
      notify(err.message, "err");
    } finally {
      setLoading((l) => ({ ...l, upload: false }));
    }
  }

  /* File retrieve */
  async function retrieveFile(e) {
    e.preventDefault();
    if (!fileName.trim()) return notify("Enter a file name", "err");
    window.open(`/api/get-file?name=${encodeURIComponent(fileName.trim())}`, "_blank");
  }

  return (
    <div className={styles.root}>
      {/* ── Toaster ── */}
      {toast && (
        <Toast msg={toast.msg} type={toast.type} onDone={() => setToast(null)} />
      )}

      {/* ── Header ── */}
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <span className={styles.logo}>
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
              <circle cx="4" cy="4" r="3" stroke="var(--accent)" strokeWidth="1.5" />
              <circle cx="18" cy="4" r="3" stroke="var(--accent)" strokeWidth="1.5" />
              <circle cx="4" cy="18" r="3" stroke="var(--accent)" strokeWidth="1.5" />
              <circle cx="18" cy="18" r="3" stroke="var(--accent)" strokeWidth="1.5" />
              <line x1="4" y1="4" x2="18" y2="18" stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 2" />
              <line x1="18" y1="4" x2="4" y2="18" stroke="var(--accent)" strokeWidth="1" strokeDasharray="3 2" />
            </svg>
          </span>
          <span className={styles.appName}>CONNECT THE DOTS</span>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.healthLabel}>SYSTEM</span>
          <StatusDot ok={health} />
          <span className={`${styles.healthText} ${health ? styles.healthOk : styles.healthErr}`}>
            {health === null ? "CHECKING…" : health ? "OPERATIONAL" : "DEGRADED"}
          </span>
          <button className={styles.refreshBtn} onClick={checkHealth} title="Re-check health">↻</button>
        </div>
      </header>

      <main className={styles.main}>
        {/* ── Metadata ── */}
        <Panel title="Metadata Service" tag="01 / STORE">
          <form className={styles.form} onSubmit={submitMeta}>
            <div className={styles.fieldRow}>
              <Field label="Title" value={metaForm.title}
                onChange={(v) => setMetaForm((f) => ({ ...f, title: v }))}
                placeholder="e.g. Project Alpha" required />
              <Field label="File Path" value={metaForm.filePath}
                onChange={(v) => setMetaForm((f) => ({ ...f, filePath: v }))}
                placeholder="/storage/uploads/file.pdf" required />
            </div>
            <Field label="Description" value={metaForm.description}
              onChange={(v) => setMetaForm((f) => ({ ...f, description: v }))}
              placeholder="Short description of the artifact…" required />
            <button className={styles.btn} disabled={loading.meta}>
              {loading.meta ? "STORING…" : "POST /api/metadata"}
            </button>
          </form>

          {metaList.length > 0 && (
            <div className={styles.metaList}>
              <p className={styles.listLabel}>GET /api/metadata → {metaList.length} record{metaList.length !== 1 ? "s" : ""}</p>
              {metaList.map((m, i) => (
                <div key={i} className={styles.metaCard}>
                  <div className={styles.metaCardTitle}>{m.title}</div>
                  <div className={styles.metaCardDesc}>{m.description}</div>
                  <div className={styles.metaCardPath}>
                    <span className={styles.metaCardPathLabel}>path</span>
                    <span className={styles.mono}>{m.filePath}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* ── File Storage ── */}
        <Panel title="File Storage Service" tag="02 / OBJECT STORE">
          <div className={styles.fileGrid}>
            {/* Upload */}
            <div className={styles.fileBlock}>
              <p className={styles.blockLabel}>POST /api/upload-file</p>
              <form className={styles.form} onSubmit={submitUpload}>
                <label className={styles.fileLabel}>
                  <input type="file" className={styles.fileHidden}
                    onChange={(e) => setFileInput(e.target.files[0] || null)} />
                  <span className={styles.fileBtn}>
                    {fileInput ? `📄 ${fileInput.name}` : "SELECT FILE"}
                  </span>
                </label>
                <button className={styles.btn} disabled={loading.upload}>
                  {loading.upload ? "UPLOADING…" : "UPLOAD TO MINIO"}
                </button>
              </form>
              {uploadedName && (
                <p className={`${styles.resultLine} ${styles.mono}`}>
                  ✓ Stored as: {uploadedName}
                </p>
              )}
            </div>

            {/* Retrieve */}
            <div className={styles.fileBlock}>
              <p className={styles.blockLabel}>GET /api/get-file?name=…</p>
              <form className={styles.form} onSubmit={retrieveFile}>
                <Field label="Object Name" value={fileName}
                  onChange={setFileName}
                  placeholder="1700000000000-example.pdf" />
                <button className={styles.btn}>RETRIEVE FILE</button>
              </form>
            </div>
          </div>
        </Panel>

        {/* ── Architecture overview ── */}
        <Panel title="Routing Architecture" tag="03 / TOPOLOGY">
          <div className={styles.arch}>
            {[
              { path: "GET /api/health", target: "Express → { status: 'ok' }" },
              { path: "POST /api/metadata", target: "Express → MongoDB" },
              { path: "GET  /api/metadata", target: "Express ← MongoDB" },
              { path: "POST /api/upload-file", target: "Express → MinIO bucket" },
              { path: "GET  /api/get-file", target: "Express ← MinIO stream" },
              { path: "/storage/*", target: "Nginx → MinIO direct" },
              { path: "/", target: "Nginx → React SPA (static)" },
            ].map(({ path, target }) => (
              <div key={path} className={styles.archRow}>
                <code className={styles.archPath}>{path}</code>
                <span className={styles.archArrow}>→</span>
                <span className={styles.archTarget}>{target}</span>
              </div>
            ))}
          </div>
        </Panel>
      </main>

      <footer className={styles.footer}>
        <span className={styles.tag}>Connect the Dots — Infrastructure Integration Challenge</span>
        <span className={styles.tag}>nginx · express · mongodb · minio · docker</span>
      </footer>
    </div>
  );
}

/* ─── Shared Field ────────────────────────────────────────────── */
function Field({ label, value, onChange, placeholder, required }) {
  return (
    <label className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <input
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
      />
    </label>
  );
}
