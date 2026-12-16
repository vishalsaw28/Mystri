import { useEffect, useState } from "react";
import { BadgeCheck, Clock3, MapPin, Search, Star, Wrench } from "lucide-react";
import type { WorkerSearchResult } from "@mystri/shared-types";
import { api } from "./api";
import { Pager } from "./ui";

type PickWorker = (worker: WorkerSearchResult) => void;
interface SearchPage {
  workers: WorkerSearchResult[];
  pagination: { pageCount: number; total: number };
}
const suggestions = ["Plumber", "Electrician", "Carpenter", "Painter", "AC repair", "Cleaning"];

export function Directory({
  view,
  contact,
  join
}: {
  view: PickWorker;
  contact: PickWorker;
  join: () => void;
}) {
  const [query, setQuery] = useState(
    () =>
      new URLSearchParams(
        location.search || (import.meta.env.DEV ? "skill=Plumber&city=Bengaluru" : "city=Bengaluru")
      )
  );
  const [skill, setSkill] = useState(query.get("skill") ?? "");
  const [results, setResults] = useState<SearchPage>();
  const [error, setError] = useState(false);
  const page = Number(query.get("page") || 1);

  useEffect(() => {
    let current = true;
    setError(false);
    setResults(undefined);
    void api<SearchPage>("/search/workers?" + query)
      .then((data) => {
        if (current) setResults(data);
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [query]);

  function search(params: URLSearchParams) {
    history.replaceState(null, "", "?" + params + "#find-workers");
    setQuery(params);
  }

  return (
    <section className="search-section" id="find-workers">
      <div className="section-topline">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            LOCAL DIRECTORY
          </div>
          <h2>What needs doing?</h2>
        </div>
        <p>Compare rates, experience and availability.</p>
      </div>
      <form
        id="directory"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const params = new URLSearchParams();
          for (const [key, value] of values)
            if (String(value).trim()) params.set(key, String(value).trim());
          params.set("page", "1");
          search(params);
        }}
      >
        <div className="search-panel">
          <label className="search-field skill-field">
            <span className="field-icon">
              <Wrench size={18} />
            </span>
            <span className="field-content">
              <small>Trade</small>
              <input
                name="skill"
                value={skill}
                maxLength={50}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="All trades"
              />
            </span>
          </label>
          <span className="search-divider" />
          <label className="search-field city-field">
            <span className="field-icon">
              <MapPin size={18} />
            </span>
            <span className="field-content">
              <small>City</small>
              <input
                name="city"
                defaultValue={query.get("city") ?? ""}
                maxLength={100}
                placeholder="All cities"
              />
            </span>
          </label>
          <button className="search-button" type="submit">
            <Search size={19} />
            Find workers
          </button>
        </div>
        <div className="filters">
          <input
            name="locality"
            defaultValue={query.get("locality") ?? ""}
            maxLength={150}
            placeholder="Neighbourhood"
            aria-label="Neighbourhood"
          />
          <select
            name="minRating"
            aria-label="Minimum rating"
            defaultValue={query.get("minRating") ?? ""}
          >
            <option value="">Any rating</option>
            <option value="4">4 stars and up</option>
            <option value="4.5">4.5 stars and up</option>
          </select>
          <label>
            <input
              type="checkbox"
              name="availableOnly"
              value="true"
              defaultChecked={query.get("availableOnly") === "true"}
            />{" "}
            Available today
          </label>
        </div>
        <div className="skill-suggestions">
          <span>Quick search</span>
          {suggestions.map((value) => (
            <button
              className={"skill-chip " + (skill === value ? "selected" : "")}
              key={value}
              type="button"
              onClick={(event) => {
                const form = event.currentTarget.form!;
                setSkill(value);
                requestAnimationFrame(() => form.requestSubmit());
              }}
            >
              {value}
            </button>
          ))}
        </div>
      </form>
      <div aria-live="polite">
        {error ? (
          <div className="inline-message error-message">
            Couldn’t load the directory. Check your connection and{" "}
            <button className="text-button" onClick={() => search(new URLSearchParams(query))}>
              try again
            </button>
            .
          </div>
        ) : !results ? (
          <p className="loading-state">Finding workers…</p>
        ) : results.workers.length === 0 ? (
          <div className="empty-state">
            <div>
              <h4>No matching workers</h4>
              <p>Try a different trade or remove a filter.</p>
            </div>
            <button className="button button-outline" onClick={join}>
              List my services
            </button>
          </div>
        ) : (
          <>
            <div className="results-heading">
              <h3>
                {results.pagination.total}{" "}
                {results.pagination.total === 1 ? "professional" : "professionals"}
              </h3>
              {query.get("city") && (
                <span className="results-location">
                  <MapPin size={15} />
                  {query.get("city")}
                </span>
              )}
            </div>
            <div className="worker-grid">
              {results.workers.map((worker) => (
                <WorkerCard
                  key={worker.id}
                  worker={worker}
                  view={() => view(worker)}
                  onContact={contact}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <Pager
        page={page}
        more={page < (results?.pagination.pageCount ?? 0)}
        change={(n) => {
          const next = new URLSearchParams(query);
          next.set("page", String(n));
          search(next);
        }}
      />
    </section>
  );
}
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function formatPrice(value: number): string {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);
}

function WorkerCard({
  worker,
  onContact,
  view
}: {
  view: () => void;
  worker: WorkerSearchResult;
  onContact: (worker: WorkerSearchResult) => void;
}) {
  const price =
    worker.hourlyRateInr !== undefined
      ? "₹" + formatPrice(worker.hourlyRateInr) + "/hr"
      : worker.dailyRateInr !== undefined
        ? "₹" + formatPrice(worker.dailyRateInr) + "/day"
        : null;

  const availability =
    worker.availabilityStatus === "available"
      ? "Available today"
      : worker.availabilityStatus === "tomorrow"
        ? "Available tomorrow"
        : "Currently unavailable";

  return (
    <article className="worker-card">
      <div className="worker-card-top">
        <div className="worker-avatar">
          {worker.profilePhotoUrl ? (
            <img src={worker.profilePhotoUrl} alt="" />
          ) : (
            <span>{initials(worker.name)}</span>
          )}
        </div>
        <div className="worker-card-main">
          <div className="worker-name-line">
            <h3>
              <button className="name-button" onClick={view}>
                {worker.name}
              </button>
            </h3>
            {worker.isDemo && <span className="sample-mark">SAMPLE</span>}
            {worker.verificationStatus === "verified" && (
              <span className="verified-mark" title="Verified profile">
                <BadgeCheck size={16} />
              </span>
            )}
          </div>
          <p>
            {worker.skillCategory}
            {worker.locality ? " · " + worker.locality : ""}
          </p>
        </div>
        <span className="worker-rating">
          <Star size={14} fill="currentColor" />
          {worker.totalReviews > 0 ? worker.ratingAvg.toFixed(1) : "New"}
        </span>
      </div>
      <div className="worker-card-description">
        {worker.bio ||
          (worker.yearsExperience === 0
            ? "New to Mystri"
            : worker.yearsExperience + " years of experience")}
      </div>
      <div className="worker-card-tags">
        <span>
          <MapPin size={14} />
          {worker.city}
        </span>
        <span>
          <Clock3 size={14} />
          {availability}
        </span>
      </div>
      <div className="worker-card-bottom">
        <div>
          <span className="worker-rate-label">Starting at</span>
          <strong>{price ?? "Ask for a quote"}</strong>
        </div>
        <div className="actions">
          <button className="contact-button" onClick={view}>
            View profile
          </button>
          {!worker.isDemo && (
            <button
              className="contact-button solid"
              type="button"
              onClick={() => onContact(worker)}
            >
              Contact
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
