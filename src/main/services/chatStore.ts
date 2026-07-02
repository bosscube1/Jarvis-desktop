import { randomUUID } from 'node:crypto'
import type { ChatMessage, ChatRole, Conversation } from '@shared/ai'
import { getDb } from '@main/core/db'

/**
 * Conversation history persistence. One conversations table, one messages
 * table; titles derive from the first user message.
 */

let ready = false

function ensureTables(): void {
  if (ready) return
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id         TEXT PRIMARY KEY,
      title      TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS messages (
      id         TEXT PRIMARY KEY,
      conv_id    TEXT NOT NULL,
      role       TEXT NOT NULL,
      content    TEXT NOT NULL,
      attachment TEXT,
      created_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages (conv_id, created_at);
  `)
  ready = true
}

export function createConversation(firstUserText: string): Conversation {
  ensureTables()
  const now = Date.now()
  const title = firstUserText.replace(/\s+/g, ' ').trim().slice(0, 48) || 'New conversation'
  const conversation: Conversation = { id: randomUUID(), title, createdAt: now, updatedAt: now }
  getDb()
    .prepare('INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)')
    .run(conversation.id, conversation.title, now, now)
  return conversation
}

export function listConversations(): Conversation[] {
  ensureTables()
  return (
    getDb()
      .prepare('SELECT id, title, created_at, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 200')
      .all() as Array<{ id: string; title: string; created_at: number; updated_at: number }>
  ).map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at, updatedAt: r.updated_at }))
}

export function getMessages(conversationId: string): ChatMessage[] {
  ensureTables()
  return (
    getDb()
      .prepare(
        'SELECT id, conv_id, role, content, attachment, created_at FROM messages WHERE conv_id = ? ORDER BY created_at ASC'
      )
      .all(conversationId) as Array<{
      id: string
      conv_id: string
      role: string
      content: string
      attachment: string | null
      created_at: number
    }>
  ).map((r) => ({
    id: r.id,
    conversationId: r.conv_id,
    role: r.role as ChatRole,
    content: r.content,
    ...(r.attachment ? { attachment: r.attachment as ChatMessage['attachment'] } : {}),
    createdAt: r.created_at
  }))
}

export function addMessage(
  conversationId: string,
  role: ChatRole,
  content: string,
  attachment?: ChatMessage['attachment']
): ChatMessage {
  ensureTables()
  const message: ChatMessage = {
    id: randomUUID(),
    conversationId,
    role,
    content,
    ...(attachment ? { attachment } : {}),
    createdAt: Date.now()
  }
  getDb()
    .prepare(
      'INSERT INTO messages (id, conv_id, role, content, attachment, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(message.id, conversationId, role, content, attachment ?? null, message.createdAt)
  getDb()
    .prepare('UPDATE conversations SET updated_at = ? WHERE id = ?')
    .run(message.createdAt, conversationId)
  return message
}

export function deleteConversation(conversationId: string): void {
  ensureTables()
  getDb().prepare('DELETE FROM messages WHERE conv_id = ?').run(conversationId)
  getDb().prepare('DELETE FROM conversations WHERE id = ?').run(conversationId)
}
