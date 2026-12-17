import { useEffect, useState } from "react";
import { Bell, ChevronRight } from "lucide-react";
import type { InboxItem, InboxPage, NotificationKind } from "@mystri/shared-types";
import { api } from "./api";
import { useAction } from "./ui";
import "./notifications.css";

const messages: Record<NotificationKind, string> = {
  contact_received: "A customer requested your contact details",
  job_started: "Your worker started the job",
  job_completed: "Your customer confirmed the job is complete",
  job_photo_shared: "Your customer shared a completion photo",
  job_cancelled: "The other person cancelled the job",
  review_received: "You received a review",
  listing_approved: "Your listing was approved",
  listing_declined: "Your listing was declined",
  listing_suspended: "Your listing was suspended",
  listing_reinstated: "Your listing was reinstated",
  report_received: "A customer reported a listing",
  report_resolved: "An admin resolved your report",
  report_dismissed: "An admin dismissed your report"
};

export function NotificationBell({ active, open }: { active: boolean; open: () => void }) {
  const [unread, setUnread] = useState(0);

  // Refresh on inbox close and when returning to the tab. Skip background tabs.
  useEffect(() => {
    if (active) return;
    let current = true;
    let loading = false;
    async function refresh() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const result = await api<{ unread: number }>("/notifications/unread");
        if (current) setUnread(result.unread);
      } catch {
        // Keep the last known count while offline. Opening the inbox retries the feed.
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active]);

  return (
    <button
      className="notification-bell"
      aria-label={`Notifications, ${unread} unread`}
      aria-haspopup="dialog"
      onClick={open}
    >
      <Bell size={20} />
      {unread > 0 && <span>{unread > 99 ? "99+" : unread}</span>}
    </button>
  );
}

export function Inbox({ open }: { open: (item: InboxItem) => void }) {
  const [page, setPage] = useState<InboxPage>();
  const [failed, setFailed] = useState(false);
  const [before, setBefore] = useState<string | null>(null);
  const [version, reload] = useState(0);
  const { run, busy, error } = useAction();

  useEffect(() => {
    let current = true;
    setFailed(false);
    setPage(undefined);
    const query = before ? "?before=" + before : "";
    void api<InboxPage>("/notifications" + query)
      .then((result) => {
        if (current) setPage(result);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [before, version]);

  const unread = page?.items.filter((item) => !item.read) ?? [];
  function readPage() {
    if (!page) return;
    void run(async () => {
      await api("/notifications/read", "PATCH", { ids: unread.map((item) => item.id) });
      setPage({ ...page, items: page.items.map((item) => ({ ...item, read: true })) });
    });
  }

  return (
    <>
      <h2 id="dialog-title">Notifications</h2>
      <div className="actions account-line">
        <button className="text-button" disabled={busy} onClick={() => reload((v) => v + 1)}>
          {failed ? "Try again" : "Refresh"}
        </button>
        {unread.length > 0 && (
          <button className="text-button" disabled={busy} onClick={readPage}>
            Mark this page as read
          </button>
        )}
      </div>
      {error}
      {failed ? (
        <p role="alert">Could not load notifications. Check your connection and try again.</p>
      ) : !page ? (
        <p role="status">Loading notifications…</p>
      ) : !page.items.length ? (
        <p>No notifications yet.</p>
      ) : (
        <ul className="inbox-list">
          {page.items.map((item) => (
            <li key={item.id}>
              <button
                className={item.read ? "inbox-item" : "inbox-item unread"}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if (!item.read) await api("/notifications/read", "PATCH", { ids: [item.id] });
                    open(item);
                  })
                }
              >
                <span>
                  <small>
                    {!item.read && <b>Unread</b>}
                    <time dateTime={item.createdAt}>
                      {new Date(item.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short"
                      })}
                    </time>
                  </small>
                  {messages[item.kind]}
                </span>
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="actions pager">
        {before && (
          <button className="contact-button" disabled={busy} onClick={() => setBefore(null)}>
            Newest
          </button>
        )}
        {page?.nextBefore && (
          <button
            className="contact-button"
            disabled={busy}
            onClick={() => setBefore(page.nextBefore)}
          >
            Older
          </button>
        )}
      </div>
    </>
  );
}
