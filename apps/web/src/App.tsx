import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  Check,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  Wrench
} from "lucide-react";
import type { User, WorkerProfile } from "@mystri/shared-types";
import { api, refresh, saveSession } from "./api";
import { SignIn } from "./SignIn";
import { Directory } from "./Directory";
import { Profile, Contact } from "./Profile";
import { WorkerEditor } from "./WorkerEditor";
import { Jobs } from "./Jobs";
import { Inbox, NotificationBell } from "./Notifications";
import { Admin } from "./Admin";
import { Modal, useAction } from "./ui";

type Panel =
  | { kind: "account" | "inbox" }
  | { kind: "job"; contactId: string; fromPhotoAlert: boolean }
  | { kind: "profile" | "contact"; worker: WorkerProfile };

export default function App() {
  const [authUser, setUser] = useState<User | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [joinWorker, setJoinWorker] = useState(false);
  const [revision, setRevision] = useState(0);
  const signOut = useAction();

  useEffect(() => {
    const changed = (event: Event) => setUser((event as CustomEvent<User | null>).detail);
    window.addEventListener("mystri-session", changed);
    void refresh()
      .catch(() => undefined)
      .finally(() => setLoaded(true));
    return () => window.removeEventListener("mystri-session", changed);
  }, []);

  function openAccount(worker: boolean) {
    setJoinWorker(worker);
    setPanel({ kind: "account" });
  }
  function contact(worker: WorkerProfile) {
    setJoinWorker(false);
    setPanel({ kind: "contact", worker });
  }
  function close() {
    setPanel(null);
  }
  function changed() {
    setRevision((value) => value + 1);
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Mystri home">
          <span className="brand-mark">
            <Wrench size={20} strokeWidth={2.4} />
          </span>
          <span>Mystri</span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <a className="nav-active" href="#find-workers">
            Find a worker
          </a>
          <a href="#how-it-works">How it works</a>
          <a href="#for-workers">For workers</a>
        </nav>
        <div className="header-tools">
          {authUser?.profileCompleted && (
            <NotificationBell
              key={authUser.id}
              active={panel?.kind === "inbox"}
              open={() => setPanel({ kind: "inbox" })}
            />
          )}
          <button className="header-action" disabled={!loaded} onClick={() => openAccount(false)}>
            {authUser?.name ? (
              <>
                <UserRound size={17} /> <span>{authUser.name.split(" ")[0]}</span>
              </>
            ) : (
              <>
                Sign in <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </header>

      <main id="top">
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              LOCAL SERVICES
            </div>
            <h1>
              Skilled hands,
              <br />
              <em>close to home.</em>
            </h1>
            <p className="hero-description">
              Find local plumbers, electricians and more. Compare rates and talk directly to the
              person doing the work.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#find-workers">
                Find a worker <ArrowRight size={17} />
              </a>
              <button className="button button-quiet" onClick={() => openAccount(true)}>
                I offer a service <ArrowDownRight size={17} />
              </button>
            </div>
            <div className="hero-proof">
              <span className="proof-icon">
                <ShieldCheck size={17} />
              </span>
              <span>
                <strong>Zero commission</strong>
                <small>Workers keep their full pay.</small>
              </span>
            </div>
          </div>

          <div className="hero-art" aria-label="Illustration of local repair work">
            <div className="art-circle art-circle-one" />
            <div className="art-circle art-circle-two" />
            <div className="art-window">
              <div className="window-sun" />
              <div className="window-pane pane-one" />
              <div className="window-pane pane-two" />
            </div>
            <div className="plant plant-one">
              <i />
              <i />
              <i />
              <b />
            </div>
            <div className="plant plant-two">
              <i />
              <i />
              <b />
            </div>
            <div className="toolbox-card">
              <div className="toolbox-handle" />
              <div className="toolbox-body">
                <Wrench size={54} strokeWidth={1.6} />
              </div>
              <div className="toolbox-feet">
                <i />
                <i />
              </div>
            </div>
            <div className="floating-note note-top">
              <span className="note-icon">
                <MapPin size={16} />
              </span>
              <span>
                <strong>Local trades</strong>
                <small>Search by neighbourhood</small>
              </span>
            </div>
            <div className="floating-note note-bottom">
              <span className="note-icon note-icon-gold">
                <Sparkles size={16} />
              </span>
              <span>
                <strong>Direct contact</strong>
                <small>Phone or WhatsApp</small>
              </span>
            </div>
            <span className="art-stamp">M</span>
          </div>
        </section>

        <Directory
          key={revision}
          view={(worker) => setPanel({ kind: "profile", worker })}
          contact={contact}
          join={() => openAccount(true)}
        />
        <section className="how-section" id="how-it-works">
          <div className="how-intro">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              HIRING DIRECTLY
            </div>
            <h2>How it works</h2>
            <p>
              You choose the worker and agree on a price together. After the job, share a review to
              help your neighbours.
            </p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <span className="step-number">01</span>
              <span className="step-icon">
                <Search size={20} />
              </span>
              <h3>Find your skill</h3>
              <p>Search for the work you need around your city.</p>
            </article>
            <article className="step-card">
              <span className="step-number">02</span>
              <span className="step-icon">
                <UserRound size={20} />
              </span>
              <h3>Know who’s nearby</h3>
              <p>Compare experience, availability and profile details.</p>
            </article>
            <article className="step-card">
              <span className="step-number">03</span>
              <span className="step-icon">
                <Check size={20} />
              </span>
              <h3>Get in touch</h3>
              <p>Call or message a worker on WhatsApp to agree on the job.</p>
            </article>
          </div>
        </section>

        <section className="worker-invite" id="for-workers">
          <div className="invite-mark">
            <Wrench size={24} />
          </div>
          <div className="invite-copy">
            <span>FOR WORKERS</span>
            <h2>
              Make good work
              <br />
              easier to find.
            </h2>
            <p>Create your profile and meet people looking for your trade.</p>
          </div>
          <button className="button invite-button" onClick={() => openAccount(true)}>
            Join as a worker <ArrowRight size={17} />
          </button>
          <span className="invite-decoration">M</span>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#top">
          <span className="brand-mark">
            <Wrench size={18} />
          </span>
          <span>Mystri</span>
        </a>
        <p>Good work, closer to home.</p>
        <span>© {new Date().getFullYear()} Mystri</span>
      </footer>

      {panel && (
        <Modal close={close} key={panel.kind + (authUser?.id ?? "")}>
          {panel.kind === "profile" ? (
            <Profile worker={panel.worker} user={authUser} contact={contact} />
          ) : !loaded ? (
            <p>Checking your session…</p>
          ) : !authUser?.profileCompleted ? (
            <>
              <SignIn setup={!!authUser} worker={joinWorker} done={saveSession} />
              {authUser && (
                <button className="text-button" onClick={() => void logout()}>
                  Sign out
                </button>
              )}
            </>
          ) : panel.kind === "inbox" ? (
            <Inbox
              open={({ contactId, kind }) =>
                setPanel((current) => {
                  if (current !== panel) return current;
                  return contactId
                    ? { kind: "job", contactId, fromPhotoAlert: kind === "job_photo_shared" }
                    : { kind: "account" };
                })
              }
            />
          ) : panel.kind === "job" ? (
            <>
              <h2 id="dialog-title">Job details</h2>
              <Jobs
                user={authUser}
                changed={changed}
                contactId={panel.contactId}
                fromPhotoAlert={panel.fromPhotoAlert}
              />
              <button className="text-button" onClick={() => openAccount(false)}>
                My account
              </button>
            </>
          ) : panel.kind === "contact" && authUser.role === "consumer" ? (
            <Contact worker={panel.worker} close={close} />
          ) : panel.kind === "contact" ? (
            <>
              <h2 id="dialog-title">Customer account needed</h2>
              <p>Only customers can request contact details.</p>
              <button className="button button-primary" onClick={() => openAccount(false)}>
                My account
              </button>
            </>
          ) : (
            <>
              <h2 id="dialog-title">{authUser.role === "admin" ? "Moderation" : authUser.name}</h2>
              <div className="actions account-line">
                <span>{authUser.phone}</span>
                <button
                  className="text-button"
                  disabled={signOut.busy}
                  onClick={() => void logout()}
                >
                  Sign out
                </button>
              </div>
              {authUser.role === "admin" ? (
                <Admin changed={changed} />
              ) : (
                <>
                  {authUser.role === "worker" && <WorkerEditor user={authUser} changed={changed} />}
                  <Jobs user={authUser} changed={changed} />
                </>
              )}
            </>
          )}
          {signOut.error}
        </Modal>
      )}
    </div>
  );

  function logout() {
    return signOut.run(async () => {
      await api("/auth/logout", "POST");
      saveSession(null);
      close();
    });
  }
}
