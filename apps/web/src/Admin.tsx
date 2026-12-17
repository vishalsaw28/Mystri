import { useEffect, useState } from "react";
import { Flag } from "lucide-react";
import type { AdminData } from "@mystri/shared-types";
import { api } from "./api";
import { Gallery } from "./Profile";
import { Pager, useAction } from "./ui";

function total(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function ReviewFlag({ count }: { count: number | null }) {
  if (count === null) return null;
  return (
    <div className="review-flag">
      <Flag size={15} aria-hidden="true" />
      <span>Flagged for review · {count} customers in 30 days</span>
    </div>
  );
}

export function Admin({ changed }: { changed: () => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminData>();
  const [version, reload] = useState(0);
  const [failed, setFailed] = useState(false);
  const { run, busy, error } = useAction();
  useEffect(() => {
    let current = true;
    setFailed(false);
    void api<AdminData>("/admin/dashboard?page=" + page)
      .then((result) => {
        if (current) setData(result);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [page, version]);

  function update(path: string, body: object) {
    void run(async () => {
      await api("/admin/" + path, "PATCH", body);
      changed();
      reload((value) => value + 1);
    });
  }

  if (failed)
    return (
      <button className="contact-button" onClick={() => reload((value) => value + 1)}>
        Reload dashboard
      </button>
    );
  if (!data) return <p>Loading dashboard…</p>;
  return (
    <>
      <div className="notice">
        {total(data.stats.workers, "worker")} · {total(data.stats.consumers, "customer")} ·{" "}
        {total(data.stats.contacts, "contact")}
      </div>
      {error}
      <div className="actions account-line">
        <h3>Open reports ({data.stats.reports})</h3>
        <button className="text-button" disabled={busy} onClick={() => reload((v) => v + 1)}>
          Refresh
        </button>
      </div>
      {data.stats.flagged > 0 && (
        <p>
          <strong>{total(data.stats.flagged, "listing")} flagged.</strong> A flag alone never hides
          a listing.
        </p>
      )}
      {data.reports.map((report) => (
        <article key={report.id} className="entry">
          <ReviewFlag count={report.reviewFlagCount} />
          <strong>
            {report.workerName} · {report.reason.replaceAll("_", " ")}
          </strong>
          <p>
            Reported by {report.reporter} · {new Date(report.createdAt).toLocaleDateString("en-IN")}
          </p>
          <p>{report.description}</p>
          <div className="actions">
            {report.suspended ? (
              <strong>Listing suspended</strong>
            ) : (
              <button
                className="contact-button"
                disabled={busy}
                onClick={() =>
                  update("workers/" + report.workerId + "/suspend", { suspended: true })
                }
              >
                Suspend worker
              </button>
            )}
            <button
              className="contact-button"
              disabled={busy}
              onClick={() => update("reports/" + report.id, { status: "resolved" })}
            >
              Resolve
            </button>
            <button
              className="contact-button"
              disabled={busy}
              onClick={() => update("reports/" + report.id, { status: "dismissed" })}
            >
              Dismiss
            </button>
          </div>
        </article>
      ))}
      <h3>Listings ({data.stats.pending} pending)</h3>
      {data.workers.map((worker) => (
        <article key={worker.id} className="entry">
          <ReviewFlag count={worker.reviewFlagCount} />
          <strong>
            {worker.name} · {worker.suspended ? "suspended" : worker.verificationStatus}
          </strong>
          <p>
            {worker.skillCategory} · {worker.locality} {worker.city} · {worker.yearsExperience}{" "}
            years
          </p>
          <p>{worker.skillTags.join(", ")}</p>
          <p>{worker.bio}</p>
          <Gallery profile={worker} />
          {!worker.profilePhotoUrl && <p>Waiting for a portrait</p>}
          <div className="actions">
            {!worker.suspended && worker.verificationStatus !== "verified" && (
              <button
                className="contact-button solid"
                disabled={busy || !worker.profilePhotoUrl}
                onClick={() => update("workers/" + worker.id + "/verify", { status: "verified" })}
              >
                Approve
              </button>
            )}
            {!worker.suspended && worker.verificationStatus !== "unverified" && (
              <button
                className="contact-button"
                disabled={busy}
                onClick={() => update("workers/" + worker.id + "/verify", { status: "unverified" })}
              >
                Decline
              </button>
            )}
            <button
              className="contact-button"
              disabled={busy}
              onClick={() =>
                update("workers/" + worker.id + "/suspend", { suspended: !worker.suspended })
              }
            >
              {worker.suspended ? "Reinstate" : "Suspend"}
            </button>
          </div>
        </article>
      ))}
      <Pager
        page={page}
        more={Math.max(data.stats.workers, data.stats.reports) > page * 20}
        change={setPage}
      />
    </>
  );
}
