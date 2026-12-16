import type { InboxItem, InboxPage, NotificationKind } from "@mystri/shared-types";
import type { PoolClient } from "pg";
import { getDatabasePool } from "../config/database.js";

export async function notify(
  client: PoolClient,
  recipientId: string,
  kind: NotificationKind,
  contactId?: string
) {
  await client.query(
    "INSERT INTO notifications (recipient_id, kind, contact_id) VALUES ($1, $2, $3)",
    [recipientId, kind, contactId]
  );
}

export async function getInbox(userId: string, before?: string): Promise<InboxPage> {
  const pageSize = 20;
  // A new event at the top must not move items between pages as someone reads.
  const { rows } = await getDatabasePool().query<InboxItem>(
    `SELECT id, kind, contact_id AS "contactId", created_at AS "createdAt",
            read_at IS NOT NULL AS read
       FROM notifications
      WHERE recipient_id = $1 AND ($2::bigint IS NULL OR id < $2)
      ORDER BY id DESC LIMIT $3`,
    [userId, before, pageSize + 1]
  );
  const items = rows.slice(0, pageSize);
  return { items, nextBefore: rows.length > pageSize ? items[pageSize - 1]!.id : null };
}

export async function countUnread(userId: string) {
  const { rows } = await getDatabasePool().query<{ unread: number }>(
    "SELECT COUNT(*)::int AS unread FROM notifications WHERE recipient_id = $1 AND read_at IS NULL",
    [userId]
  );
  return rows[0]!;
}

export async function markRead(userId: string, ids: string[]) {
  await getDatabasePool().query(
    `UPDATE notifications SET read_at = NOW()
      WHERE recipient_id = $1 AND id = ANY($2::bigint[]) AND read_at IS NULL`,
    [userId, ids]
  );
  return countUnread(userId);
}
