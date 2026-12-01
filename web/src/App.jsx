import { useEffect, useState } from "react";
import { predictImage } from "./api.js";
import Navbar from "./components/Navbar.jsx";
import About from "./pages/About.jsx";

// Turns a successful answer from /predict into plain sentences.
// The raw response is still shown under "Technical response".
function describeResult(data) {
  const total = data.crops_analyzed;
  // fake_crop_ratio is the share of crops that voted fake, so this is the number of crops
  const flagged = Math.round(data.fake_crop_ratio * total);
  const isFake = data.label === "fake";

  const headline = isFake
    ? "This image is likely AI-generated."
    : "This image is likely a real photo.";

  let explanation;
  if (total === 1) {
    explanation = isFake
      ? "The detector studied the fine pixel texture of the image and found patterns that are typical of AI-generated images."
      : "The detector studied the fine pixel texture of the image and found patterns that are typical of real camera photos.";
  } else if (flagged === total) {
    explanation = `The image was checked in ${total} parts, and all of them looked AI-generated.`;
  } else if (flagged === 0) {
    explanation = `The image was checked in ${total} parts, and none of them looked AI-generated.`;
  } else if (flagged * 2 === total) {
    explanation = `The image was checked in ${total} parts, and ${flagged} of them looked AI-generated, exactly half. In a tie, the detector decides by its average confidence across the parts.`;
  } else {
    explanation = `The image was checked in ${total} parts, and ${flagged} of them looked AI-generated, which is ${
      isFake ? "more" : "fewer"
    } than half.`;
  }

  return { headline, explanation };
}

function Home() {
  const [previewUrl, setPreviewUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [isJpeg, setIsJpeg] = useState(false);
  const [slow, setSlow] = useState(false);

  // After 5 seconds of waiting, tell the user the server may be starting up (it sleeps when idle)
  useEffect(() => {
    if (!loading) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, [loading]);

  // Ctrl+V: use an image from the clipboard (for example a screenshot)
  useEffect(() => {
    function handlePaste(e) {
      const file = e.clipboardData.files[0];
      if (file) handleFile(file);
    }
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  });

  // "Try another image": clear the preview and the result
  function reset() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setResult(null);
    setIsJpeg(false);
  }

  async function handleFile(file) {
    // Ignore new files while one is being analyzed, so two answers cannot race
    if (!file || loading) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setResult({
        status: 400,
        ms: 0,
        data: { message: "Please choose a JPG or PNG image." },
      });
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);

    setPreviewUrl(URL.createObjectURL(file));
    setIsJpeg(file.type === "image/jpeg");
    setResult(null);
    setLoading(true);

    try {
      setResult(await predictImage(file));
    } finally {
      setLoading(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files[0]);
  }

  let summary = "";
  let explanation = "";
  let summaryClass = "";
  let votes = null; // one entry per crop: true if that crop looked AI-generated

  if (result) {
    const { status, data } = result;

    if (status === null) {
      // No answer at all: the technical reason is still in "Technical response"
      summary = "We could not reach the server. Please check your connection and try again.";
      summaryClass = "bad";
    } else if (status < 400 && data.status === "success") {
      ({ headline: summary, explanation } = describeResult(data));
      summaryClass = data.label;
      const flagged = Math.round(data.fake_crop_ratio * data.crops_analyzed);
      votes = Array.from({ length: data.crops_analyzed }, (_, i) => i < flagged);
    } else {
      summary =
        (data && data.message) ||
        (typeof data === "string" ? data : "Request failed");
      summaryClass = "bad";
    }
  }

  return (
    <main className="home-page">
      <section className="home-intro">
        <p className="eyebrow">DIGITAL AUTHENTICITY CHECK</p>
        <h1>
          AI Image <span>Detector</span>
        </h1>
        <p className="home-subtitle">
          See what may be behind the pixels. Upload an image and let our
          model analyze it.
        </p>
      </section>

      <label
        className={[
          "drop-zone",
          dragging && "over",
          previewUrl && "has-preview",
          loading && "scanning",
        ]
          .filter(Boolean)
          .join(" ")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        {previewUrl ? (
          <span className="preview-frame">
            <img src={previewUrl} alt="Selected upload" />
            {loading && <span className="scan-line" aria-hidden="true" />}
          </span>
        ) : (
          <>
            <span className="upload-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 16V4" />
                <path d="m6 10 6-6 6 6" />
                <path d="M4 20h16" />
              </svg>
            </span>
            <strong>Drop your image here</strong>
            <span className="drop-copy">or click to browse your files</span>
            <span className="file-hint">JPG or PNG · Up to 10 MB · You can also paste an image with Ctrl+V</span>
            <span className="file-hint">Your image is analyzed in memory and never stored.</span>
          </>
        )}

        <input
          type="file"
          accept="image/jpeg,image/png"
          className="visually-hidden"
          disabled={loading}
          onChange={(e) => {
            handleFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>

      {previewUrl && !loading && (
        <button className="reset-button" onClick={reset}>
          <svg className="reset-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7" />
            <path d="M3 4v5h5" />
          </svg>
          Try another image
        </button>
      )}

      {loading && (
        <div className="loading-state" role="status">
          <span className="spinner" />
          Analyzing image…
        </div>
      )}

      {loading && slow && (
        <p className="slow-note">
          The server may be starting up. This can take up to 30 seconds.
        </p>
      )}

      {result && (
        <section
          className={`result-panel ${summaryClass}`}
          key={`${result.status}-${result.ms}`}
          role="status"
        >
          <p className={`summary ${summaryClass}`}>{summary}</p>
          {votes && votes.length > 1 && (
            <ul className="votes" aria-label="How each part of the image was judged">
              {votes.map((isFake, i) => (
                <li
                  key={i}
                  className={isFake ? "vote fake" : "vote real"}
                  style={{ animationDelay: `${Math.min(i * 70, 500)}ms` }}
                  title={`Part ${i + 1}: ${isFake ? "looked AI-generated" : "looked real"}`}
                >
                  <span className="visually-hidden">
                    Part {i + 1}: {isFake ? "looked AI-generated" : "looked real"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {explanation && <p className="explanation">{explanation}</p>}
          {explanation && isJpeg && (
            <p className="explanation">
              Note: photos saved as JPEG, or sent through chat apps, are harder
              to judge, so this result may be less reliable.
            </p>
          )}
          <p className="small">
            {result.status === null ? "No response" : `HTTP ${result.status}`}
            {" · "}
            {result.ms} ms
          </p>
          <details>
            <summary>Technical response</summary>
            <pre>
              {typeof result.data === "string"
                ? result.data
                : JSON.stringify(result.data, null, 2)}
            </pre>
          </details>
        </section>
      )}

      <p className="home-disclaimer">
        This result is an estimate, not a guarantee. Use additional context
        when evaluating an image’s authenticity.
      </p>
    </main>
  );
}

export default function App() {
  const isAbout =
    window.location.pathname.replace(/\/+$/, "") === "/about";

  return (
    <div className="app-shell">
      <Navbar active={isAbout ? "about" : "home"} />
      {isAbout ? <About /> : <Home />}
    </div>
  );
}
