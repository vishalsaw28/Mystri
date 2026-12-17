import { useEffect, useState } from "react";
import type { Job, User } from "@mystri/shared-types";
import { api } from "./api";
import { Pager, useAction } from "./ui";
import { Report } from "./Profile";
import { JobPhoto } from "./JobPhoto";

interface JobsProps {
  user: User;
  changed: () => void;
  contactId?: string;
  fromPhotoAlert?: boolean;
}

export function Jobs({ user, changed, contactId, fromPhotoAlert }: JobsProps) {
  const [jobs, setJobs] = useState<Job[]>();
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const { busy, run, error } = useAction();
  const worker = user.role === "worker";

  useEffect(() => {
    let current = true;
    setFailed(false);
    const request = contactId
      ? api<{ job: Job }>("/contacts/" + contactId).then(({ job }) => [job])
      : api<{ jobs: Job[] }>("/contacts?page=" + page).then(({ jobs }) => jobs);
    void request
      .then((result) => {
        if (current) setJobs(result);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [page, version, contactId]);

  function update(job: Job, status: string) {
    void run(async () => {
      await api("/contacts/" + job.id + "/status", "PATCH", { status });
      setVersion((value) => value + 1);
    });
  }

  function photoChanged(id: string, hasPhoto: boolean) {
    setJobs((list) => list?.map((job) => (job.id === id ? { ...job, hasPhoto } : job)));
  }

  return (
    <>
      <div className="actions account-line">
        <h3>{contactId ? "Job status" : "My jobs"}</h3>
        <button className="text-button" onClick={() => setVersion((v) => v + 1)}>
          Refresh
        </button>
      </div>
      {error}
      {failed ? (
        <p role="alert">Jobs could not be loaded.</p>
      ) : !jobs ? (
        <p>Loading jobs…</p>
      ) : !jobs.length ? (
        <p>No contacts here yet.</p>
      ) : (
        jobs.map((job) => (
          <article className="entry" key={job.id}>
            <strong>{worker ? job.consumerName : job.workerName}</strong>
            <p>
              {new Date(job.contactedAt).toLocaleDateString("en-IN")} ·{" "}
              {job.status.replace("_", " ")}
            </p>
            <p>{job.description}</p>
            {job.status === "initiated" && !worker && (
              <p>Waiting for the worker to start the job.</p>
            )}
            {job.status === "in_progress" && worker && <p>The customer can confirm completion.</p>}
            <div className="actions">
              {job.status === "initiated" && worker && (
                <button
                  className="contact-button solid"
                  disabled={busy}
                  onClick={() => update(job, "in_progress")}
                >
                  Start job
                </button>
              )}
              {job.status === "in_progress" && !worker && (
                <button
                  className="contact-button solid"
                  disabled={busy}
                  onClick={() => update(job, "completed")}
                >
                  Confirm completion
                </button>
              )}
              {["initiated", "in_progress"].includes(job.status) && (
                <button
                  className="contact-button"
                  disabled={busy}
                  onClick={() => update(job, "cancelled")}
                >
                  Cancel job
                </button>
              )}
            </div>
            {fromPhotoAlert && !job.hasPhoto && (
              <p role="status">This photo is no longer shared.</p>
            )}
            {job.status === "completed" && (!worker || job.hasPhoto) && (
              <JobPhoto
                job={job}
                customer={!worker}
                changed={(hasPhoto) => photoChanged(job.id, hasPhoto)}
              />
            )}
            {job.status === "completed" &&
              (job.reviewed ? (
                <p>Review submitted</p>
              ) : (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    void run(async () => {
                      await api("/reviews", "POST", {
                        contactId: job.id,
                        rating: Number(data.get("rating")),
                        reviewText: data.get("reviewText")
                      });
                      setVersion((v) => v + 1);
                      changed();
                    });
                  }}
                >
                  <label>
                    Rate your {worker ? "customer" : "worker"}
                    <select name="rating" className="text-input" required defaultValue="">
                      <option value="" disabled>
                        Choose a rating
                      </option>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option value={n} key={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Review
                    <textarea name="reviewText" className="contact-note-input" maxLength={500} />
                  </label>
                  <button disabled={busy} className="contact-button solid">
                    Submit review
                  </button>
                </form>
              ))}
            {!worker && <Report id={job.workerId} />}
          </article>
        ))
      )}
      <Pager page={page} more={jobs?.length === 20} change={setPage} />
    </>
  );
}
