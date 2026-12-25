INSERT INTO "User" ("id", "name", "email", "passwordHash", "role", "createdAt") VALUES
  ('u_admin', 'مشرف تجريبي', 'admin@example.test', 'synthetic', 'ADMIN', '2026-01-01T10:00:00Z'),
  ('u_reader', 'قارئ تجريبي', 'reader@example.test', 'synthetic', 'USER', '2026-01-02T10:00:00Z');

INSERT INTO "Session" ("id", "token", "userId", "expiresAt", "createdAt") VALUES
  ('s_1', 'synthetic-token-1', 'u_reader', '2027-01-01T00:00:00Z', '2026-01-03T10:00:00Z');

INSERT INTO "Discussion" ("id", "kind", "sectionId", "sectionTitle", "bookTitle", "blockIndex", "selectedText", "charStart", "charEnd", "status", "createdById", "createdAt") VALUES
  ('d_1', 'DISCUSSION', '5/5-9', 'مبحث تجريبي', 'الباب الخامس', 2, 'نص مختار «تجريبي» ﴿آية﴾', 3, 25, 'OPEN', 'u_reader', '2026-01-04T10:00:00Z');

INSERT INTO "Message" ("id", "discussionId", "authorId", "authorName", "authorRole", "text", "likes", "createdAt") VALUES
  ('m_1', 'd_1', 'u_reader', 'قارئ تجريبي', 'USER', 'سؤال تجريبي مع "علامات" وسطر', ARRAY['u_admin'], '2026-01-04T11:00:00Z'),
  ('m_2', 'd_1', 'u_admin', 'مشرف تجريبي', 'ADMIN', 'ردّ تجريبي', ARRAY[]::text[], '2026-01-04T12:00:00Z');
UPDATE "Message" SET "parentMessageId" = 'm_1' WHERE "id" = 'm_2';

INSERT INTO "PublicComment" ("id", "sectionId", "sectionTitle", "bookTitle", "name", "email", "text", "status", "createdAt", "adminReply", "adminReplyAt") VALUES
  ('c_1', '1/1-1', 'مبحث تجريبي', 'الباب الأول', 'زائر', NULL, 'تعليق تجريبي', 'APPROVED', '2026-01-05T10:00:00Z', 'رد المشرف', '2026-01-05T12:00:00Z');

INSERT INTO "Question" ("id", "name", "email", "chapter", "text", "isRead", "createdAt") VALUES
  ('q_1', 'زائر', 'visitor@example.test', 'تواصل: اختبار', 'رسالة تواصل تجريبية', false, '2026-01-06T10:00:00Z');

INSERT INTO "Notification" ("id", "userId", "type", "discussionId", "sectionId", "sectionTitle", "text", "read", "createdAt") VALUES
  ('n_1', 'u_reader', 'reply', 'd_1', '5/5-9', 'مبحث تجريبي', 'إشعار تجريبي', false, '2026-01-04T12:00:01Z');

INSERT INTO "SiteSetting" ("id", "commentsEnabled", "lockedSections", "updatedAt") VALUES
  ('singleton', true, ARRAY['7/7-1'], '2026-01-07T10:00:00Z');
