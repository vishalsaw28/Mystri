import { useEffect, useState } from "react";
import { Camera } from "lucide-react";
import type { Job } from "@mystri/shared-types";
import { api, fetchJobPhoto } from "./api";
import { useAction } from "./ui";

interface JobPhotoProps {
  job: Job;
  customer: boolean;
  changed: (hasPhoto: boolean) => void;
}

function photoPath(job: Job) {
  return "/contacts/" + job.id + "/photo";
}

interface PreviewProps {
  source: Job | File;
  onReady: () => void;
}

function Preview({ source, onReady }: PreviewProps) {
  const local = source instanceof File;
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const unavailable = "Photo unavailable. Refresh your jobs and try again.";

  // Refresh supplies a new job even when the photo URL stays the same.
  // Keep a local selection intact until the customer shares or cancels it.
  useEffect(() => {
    let current = true;
    let url = "";
    setImage("");
    setError("");
    const photo = local ? Promise.resolve(source) : fetchJobPhoto(photoPath(source));
    void photo
      .then((blob) => {
        if (!current) return;
        url = URL.createObjectURL(blob);
        setImage(url);
      })
      .catch(() => {
        if (current) setError(unavailable);
      });
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, local]);

  if (error) return <p role="alert">{error}</p>;
  if (!image) return <p role="status">Loading photo…</p>;
  return (
    <img
      src={image}
      alt={local ? "Preview before sharing" : "Completed work"}
      onLoad={({ currentTarget }) => {
        if (!local) return;
        if (currentTarget.naturalWidth * currentTarget.naturalHeight > 25_000_000) {
          setError("Choose a photo up to 25 megapixels.");
          return;
        }
        onReady();
      }}
      onError={() => setError(local ? "Choose a valid image." : unavailable)}
    />
  );
}

export function JobPhoto({ job, customer, changed }: JobPhotoProps) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [ready, setReady] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const { busy, run, error, clearError } = useAction();

  function cancel() {
    setFile(null);
    setReady(false);
    setDeleting(false);
    setMessage("");
    clearError();
  }

  function choose(selected?: File) {
    if (!selected) return;
    setMessage("");
    setReady(false);
    void run(async () => {
      if (selected.size > 5 * 1024 * 1024) throw new Error("Choose a photo up to 5 MB.");
      if (!["image/jpeg", "image/png", "image/webp"].includes(selected.type)) {
        throw new Error("Choose a JPEG, PNG or WebP.");
      }
      setFile(selected);
    });
  }

  function save(method: "PUT" | "DELETE") {
    setMessage("");
    void run(async () => {
      const result = await api<{ hasPhoto: boolean }>(
        photoPath(job),
        method,
        method === "PUT" ? file : undefined
      );
      changed(result.hasPhoto);
      setFile(null);
      setDeleting(false);
      setMessage(result.hasPhoto ? "Photo shared with your worker." : "Photo removed.");
    });
  }

  return (
    <section className="job-photo">
      <button
        className="text-button"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          setOpen(!open);
          cancel();
        }}
      >
        <Camera size={16} aria-hidden="true" />
        {open
          ? "Close photo panel"
          : job.hasPhoto
            ? "View completion photo"
            : "Add completion photo (optional)"}
      </button>
      {open && (
        <>
          <p>
            {file
              ? "This preview stays on your device until you share it with your worker."
              : "Only the customer and worker on this job can see the photo."}
          </p>
          {(job.hasPhoto || file) && (
            <Preview
              key={file ? "preview" : "saved"}
              source={file ?? job}
              onReady={() => setReady(true)}
            />
          )}
          {customer && !deleting && (
            <>
              <p>Avoid faces, personal documents and addresses.</p>
              {!file && (
                <div className="file-field">
                  <label>
                    {job.hasPhoto ? "Choose replacement" : "Choose photo"}
                    <input
                      type="file"
                      disabled={busy}
                      accept="image/png,image/jpeg,image/webp"
                      aria-describedby={"photo-limits-" + job.id}
                      onChange={(event) => {
                        choose(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  <small id={"photo-limits-" + job.id}>
                    JPEG, PNG or WebP up to 5 MB and 25 megapixels.
                  </small>
                </div>
              )}
              {file ? (
                <div className="actions">
                  <button
                    className="contact-button solid"
                    disabled={busy || !ready}
                    onClick={() => save("PUT")}
                  >
                    {job.hasPhoto ? "Replace photo" : "Share photo"}
                  </button>
                  <button className="text-button" disabled={busy} onClick={cancel}>
                    Cancel
                  </button>
                </div>
              ) : (
                job.hasPhoto && (
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => {
                      setMessage("");
                      clearError();
                      setDeleting(true);
                    }}
                  >
                    Remove photo
                  </button>
                )
              )}
            </>
          )}
          {deleting && (
            <>
              <p>Remove this photo for both of you?</p>
              <div className="actions">
                <button className="contact-button" disabled={busy} onClick={() => save("DELETE")}>
                  Confirm removal
                </button>
                <button className="text-button" disabled={busy} onClick={cancel}>
                  Cancel
                </button>
              </div>
            </>
          )}
          {busy && <p role="status">Saving…</p>}
          {message && (
            <p className="notice" role="status">
              {message}
            </p>
          )}
          {error}
        </>
      )}
    </section>
  );
}
