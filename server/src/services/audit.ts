import { getDb } from '../db/database.js';

export function logAudit(
  actor: string,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string | number,
  details: string
): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO audit_logs (actor, actor_role, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(actor, actorRole, action, entityType, String(entityId), details, new Date().toISOString());
}
