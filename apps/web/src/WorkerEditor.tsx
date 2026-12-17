import { useEffect, useState } from "react";
import type { User, WorkerProfile } from "@mystri/shared-types";
import { api, ApiError } from "./api";
import { useAction } from "./ui";

interface Listing {
  profile: WorkerProfile;
}
const load = async () => (await api<Listing>("/workers/me")).profile;

export function WorkerEditor({ user, changed }: { user: User; changed: () => void }) {
  const [profile, setProfile] = useState<WorkerProfile | null>();
  const [edit, setEdit] = useState(false);
  const [failed, setFailed] = useState(false);
  const { busy, run, error } = useAction();
  const path = "/workers/" + user.id;

  useEffect(() => {
    void load()
      .then(setProfile)
      .catch((error) => {
        if (error instanceof ApiError && error.status === 404) setProfile(null);
        else setFailed(true);
      });
  }, []);

  function mutate(action: () => Promise<unknown>) {
    void run(async () => {
      await action();
      setProfile(await load());
      setEdit(false);
      changed();
    });
  }

  function upload(kind: "portrait" | "work") {
    return (
      <label className="file-field">
        {kind === "portrait" ? "Profile portrait" : "Add work photo"}
        <input
          type="file"
          disabled={busy}
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file)
              mutate(async () => {
                if (file.size > 5 * 1024 * 1024) throw new Error("Choose a photo up to 5 MB.");
                await api(path + "/photos?kind=" + kind, "POST", file);
              });
          }}
        />
      </label>
    );
  }

  if (failed) return <p role="alert">Could not load your profile. Reopen your account to retry.</p>;
  if (profile === undefined) return <p>Loading your profile…</p>;
  if (!profile || edit)
    return (
      <form
        className="editor"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          function field(key: string) {
            return String(values.get(key) ?? "").trim();
          }
          const data = {
            skillCategory: field("skill"),
            skillTags: field("tags")
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            yearsExperience: Number(field("years")),
            city: field("city"),
            locality: field("locality") || undefined,
            hourlyRateInr: field("hourly") ? Number(field("hourly")) : undefined,
            dailyRateInr: field("daily") ? Number(field("daily")) : undefined,
            bio: field("bio"),
            availabilityStatus: profile?.availabilityStatus ?? "available"
          };
          mutate(() => api("/workers/register", "POST", data));
        }}
      >
        <h3>{profile ? "Edit your listing" : "List your services"}</h3>
        <p>
          After saving, add a portrait for approval. Signed-in customers can request your number
          once your listing is public.
        </p>
        <div className="form-row">
          <label>
            Trade
            <input
              name="skill"
              required
              className="text-input"
              minLength={2}
              maxLength={50}
              placeholder="Plumber"
              defaultValue={profile?.skillCategory}
            />
          </label>
          <label>
            Years in trade
            <input
              name="years"
              required
              className="text-input"
              type="number"
              min="0"
              max="60"
              defaultValue={profile?.yearsExperience}
            />
          </label>
        </div>
        <label>
          Services, separated by commas
          <input
            name="tags"
            className="text-input"
            placeholder="Pipe fitting, leak repair"
            defaultValue={profile?.skillTags.join(", ")}
          />
        </label>
        <div className="form-row">
          <label>
            City
            <input
              name="city"
              required
              className="text-input"
              minLength={2}
              maxLength={100}
              defaultValue={profile?.city}
            />
          </label>
          <label>
            Neighbourhood
            <input
              name="locality"
              className="text-input"
              maxLength={150}
              defaultValue={profile?.locality}
            />
          </label>
        </div>
        <div className="form-row">
          <label>
            ₹ per hour
            <input
              name="hourly"
              className="text-input"
              type="number"
              min="0"
              max="1000000"
              defaultValue={profile?.hourlyRateInr}
            />
          </label>
          <label>
            ₹ per day
            <input
              name="daily"
              className="text-input"
              type="number"
              min="0"
              max="1000000"
              defaultValue={profile?.dailyRateInr}
            />
          </label>
        </div>
        <label>
          About your work
          <textarea
            name="bio"
            className="contact-note-input"
            maxLength={300}
            defaultValue={profile?.bio}
          />
        </label>
        {error}
        <button className="button button-primary modal-submit" disabled={busy}>
          Save listing
        </button>
        {profile && (
          <button className="text-button" type="button" onClick={() => setEdit(false)}>
            Cancel
          </button>
        )}
      </form>
    );

  return (
    <section className="editor">
      <div className="actions account-line">
        <h3>
          {profile.skillCategory} · {profile.city}
        </h3>
        <button className="text-button" onClick={() => setEdit(true)}>
          Edit listing
        </button>
      </div>
      <p role="status" className="notice">
        {profile.verificationStatus === "verified"
          ? "Listed publicly. Profile edits and new photos need approval again."
          : !profile.profilePhotoUrl
            ? "Add a clear portrait so an admin can approve your listing."
            : profile.verificationStatus === "submitted"
              ? "Saved. Waiting for admin approval."
              : "Listing declined. Edit your details and submit again."}
      </p>
      <label>
        Availability
        <select
          disabled={busy}
          className="text-input"
          value={profile.availabilityStatus}
          onChange={(event) => {
            const availabilityStatus = event.target.value;
            mutate(() => api(path + "/availability", "PATCH", { availabilityStatus }));
          }}
        >
          <option value="available">Available today</option>
          <option value="tomorrow">Available tomorrow</option>
          <option value="unavailable">Unavailable</option>
        </select>
      </label>
      <h3>Photos</h3>
      <p>JPEG, PNG or WebP up to 5 MB each.</p>
      {profile.profilePhotoUrl && (
        <img className="portrait" src={profile.profilePhotoUrl} alt="Current portrait" />
      )}
      {upload("portrait")}
      <p>Work samples · {profile.workPhotoUrls.length} / 5</p>
      <div className="gallery">
        {profile.workPhotoUrls.map((url, i) => (
          <div key={url}>
            <img src={url} alt={"Work sample " + (i + 1)} />
            <button
              className="text-button"
              disabled={busy}
              onClick={() => mutate(() => api(path + "/photos", "DELETE", { url }))}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      {profile.workPhotoUrls.length < 5 && upload("work")}
      {busy && <p role="status">Saving…</p>}
      {error}
    </section>
  );
}
