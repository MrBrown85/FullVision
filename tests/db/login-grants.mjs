/*
 * The two edge-function logins, fv_student_submit and fv_teacher_cards, as live has them on the old tables, for the student
 * route tests (tests/db/student-routes.mjs) and the old app's saves (e2e-saves/local-database.js). The rebuilt database has
 * neither login: database/old/ prints grants to anon, authenticated, service_role and public only. The SQL makes them and
 * ends by answering, as jsonb, each login's granted signatures and those skipped as no longer there.
 */
import { readFileSync } from 'node:fs';

export const loginGrantsSql = () =>
  readFileSync(new URL('../../database/old/login-grants.sql', import.meta.url), 'utf-8');
