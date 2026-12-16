import { useEffect, useState } from "react";
import { MessageCircle, PhoneCall } from "lucide-react";
import type { Review, User, WorkerProfile } from "@mystri/shared-types";
import { api } from "./api";
import { Pager, useAction } from "./ui";

export function Gallery({ profile }: { profile: WorkerProfile }) {
  const photos = [profile.profilePhotoUrl, ...profile.workPhotoUrls];
  return (
    <div className="gallery">
      {photos.map(
        (url, index) =>
          url && (
            <a href={url} key={url} target="_blank" rel="noreferrer">
              <img loading="lazy" src={url} alt={index ? "Work sample " + index : profile.name} />
            </a>
          )
      )}
    </div>
  );
}

export function Report({ id }: { id: string }) {
  const { run, busy, error } = useAction();
  const [sent, setSent] = useState(false);
  if (sent) return <p role="status">Sent for admin review.</p>;
  return (
    <details>
      <summary>Report this listing</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void run(async () => {
            await api("/reports", "POST", { reportedWorkerId: id, ...Object.fromEntries(data) });
            setSent(true);
          });
        }}
      >
        <label>
          Reason
          <select className="text-input" name="reason" required>
            <option value="fake_profile">Fake profile</option>
            <option value="no_show">Did not arrive</option>
            <option value="overcharge">Overcharging</option>
            <option value="abusive">Abusive behaviour</option>
            <option value="spam">Spam</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Details
          <textarea className="contact-note-input" name="description" maxLength={500} />
        </label>
        {error}
        <button className="contact-button" disabled={busy}>
          Send report
        </button>
      </form>
    </details>
  );
}

export function Profile({
  worker,
  user,
  contact
}: {
  worker: WorkerProfile;
  user: User | null;
  contact: (w: WorkerProfile) => void;
}) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setFailed(false);
    void api<{ reviews: Review[] }>("/reviews/" + worker.id + "?page=" + page)
      .then((result) => {
        if (current) setReviews(result.reviews);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [worker.id, page]);

  return (
    <>
      <div className="eyebrow">{worker.isDemo ? "SAMPLE LISTING" : "APPROVED LISTING"}</div>
      <h2 id="dialog-title">{worker.name}</h2>
      <p>{[worker.skillCategory, worker.locality, worker.city].filter(Boolean).join(" · ")}</p>
      <Gallery profile={worker} />
      <p>
        {worker.yearsExperience} years of experience ·{" "}
        {worker.availabilityStatus === "available"
          ? "Available today"
          : worker.availabilityStatus === "tomorrow"
            ? "Available tomorrow"
            : "Unavailable"}
      </p>
      <p>{worker.skillTags.join(" · ")}</p>
      <p>{worker.bio}</p>
      <strong>
        {[
          worker.hourlyRateInr !== undefined && "₹" + worker.hourlyRateInr + "/hour",
          worker.dailyRateInr !== undefined && "₹" + worker.dailyRateInr + "/day"
        ]
          .filter(Boolean)
          .join(" · ") || "Ask for a quote"}
      </strong>
      {worker.isDemo ? (
        <p>Sample profiles are for preview only.</p>
      ) : (
        <button className="button button-primary modal-submit" onClick={() => contact(worker)}>
          Contact {worker.name.split(" ")[0]}
        </button>
      )}
      <h3>Reviews ({worker.totalReviews})</h3>
      {failed ? (
        <p role="alert">Reviews unavailable.</p>
      ) : !worker.totalReviews ? (
        <p>No reviews yet.</p>
      ) : (
        reviews.map((review) => (
          <div className="entry" key={review.id}>
            <strong>
              {review.name} · {review.rating}/5
            </strong>
            <p>{review.text}</p>
          </div>
        ))
      )}
      <Pager page={page} more={worker.totalReviews > page * 20} change={setPage} />
      {!worker.isDemo && user?.role === "consumer" && <Report id={worker.id} />}
    </>
  );
}

interface Reveal {
  workerPhone: string;
  contactMethod: "phone" | "whatsapp";
}

export function Contact({ worker, close }: { worker: WorkerProfile; close: () => void }) {
  const [method, choose] = useState("phone");
  const [result, setResult] = useState<Reveal>();
  const { busy, run, error } = useAction();
  if (result) {
    const whatsapp = result.contactMethod === "whatsapp";
    const link = whatsapp
      ? "https://wa.me/" + result.workerPhone.replace(/\D/g, "")
      : "tel:" + result.workerPhone;
    return (
      <>
        <h2 id="dialog-title">{worker.name}</h2>
        <p className="revealed-phone">{result.workerPhone}</p>
        <a
          href={link}
          target={whatsapp ? "_blank" : undefined}
          rel="noreferrer"
          className="button button-primary modal-submit"
        >
          {whatsapp ? "Open WhatsApp" : "Call now"}
        </a>
        <p>Open your account to track this job and leave a review after completion.</p>
        <button className="text-button" onClick={close}>
          Back to workers
        </button>
      </>
    );
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const note = new FormData(event.currentTarget).get("note");
        void run(async () => {
          const data = await api<{ contact: Reveal }>("/contacts", "POST", {
            workerId: worker.id,
            contactMethod: method,
            jobDescription: note
          });
          setResult(data.contact);
        });
      }}
    >
      <h2 id="dialog-title">Contact {worker.name}</h2>
      <p className="modal-description">Choose how you’d like to talk about your job.</p>
      <div className="contact-method-grid">
        {["phone", "whatsapp"].map((option) => (
          <button
            type="button"
            key={option}
            className={"contact-method " + (method === option ? "active" : "")}
            aria-pressed={method === option}
            onClick={() => choose(option)}
          >
            {option === "phone" ? (
              <>
                <PhoneCall size={18} />
                Phone call
              </>
            ) : (
              <>
                <MessageCircle size={18} />
                WhatsApp
              </>
            )}
          </button>
        ))}
      </div>
      <label className="form-label contact-note-label">
        Job description (optional)
        <textarea name="note" className="contact-note-input" maxLength={500} />
      </label>
      <p>
        Confirming shares your name and note with the worker and uses one of your ten daily
        contacts.
      </p>
      {error}
      <button className="button button-primary modal-submit" disabled={busy}>
        Reveal number
      </button>
    </form>
  );
}
