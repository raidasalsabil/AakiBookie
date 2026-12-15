// Backend calls for teachers, classes, homework and joining by code.
import { sb, must, isConfigured } from './api.js';

const need = () => {
  if (!isConfigured) throw new Error('Classes need the Supabase backend. Fill in js/config.js first.');
};

const MESSAGES = {
  bad_code: 'That class code was not found. Check it and try again.',
  class_full: 'This class is full. Please ask the teacher.',
  not_signed_in: 'Please sign in first.',
  not_your_child: 'That child profile is not on this account.',
};
export function friendly(e) {
  const m = (e && e.message) || '';
  for (const k of Object.keys(MESSAGES)) if (m.includes(k)) return MESSAGES[k];
  return m || 'Something went wrong.';
}

export const classApi = {
  async getTeacher() {
    need(); const c = await sb();
    const { data, error } = await c.from('teachers').select('*').maybeSingle();
    if (error) throw error;
    return data;
  },
  async createTeacher(displayName) {
    need(); const c = await sb();
    return must(await c.from('teachers').insert({ display_name: displayName }).select().single());
  },
  async listClasses() {
    need(); const c = await sb();
    return must(await c.from('classes').select('*').order('created_at'));
  },
  async createClass(name) {
    need(); const c = await sb();
    return must(await c.from('classes').insert({ name }).select().single());
  },
  async deleteClass(id) {
    need(); const c = await sb();
    must(await c.from('classes').delete().eq('id', id));
  },
  // Different children across all of this teacher's classes.
  async seatUsage(classIds) {
    need();
    if (!classIds.length) return 0;
    const c = await sb();
    const rows = must(await c.from('class_members').select('child_id').in('class_id', classIds));
    return new Set(rows.map((r) => r.child_id)).size;
  },
  async roster(classId) {
    need(); const c = await sb();
    const members = must(await c.from('class_members')
      .select('child_id, joined_at, children(id, nickname, avatar)').eq('class_id', classId));
    const ids = members.map((m) => m.child_id);
    const prog = ids.length
      ? must(await c.from('progress').select('child_id, level_id, status').in('child_id', ids)) : [];
    return members.map((m) => ({
      childId: m.child_id,
      nickname: m.children?.nickname ?? '(child)',
      avatar: m.children?.avatar ?? 'star',
      done: prog.filter((p) => p.child_id === m.child_id && p.status === 'completed').length,
    }));
  },
  async removeMember(classId, childId) {
    need(); const c = await sb();
    must(await c.from('class_members').delete().eq('class_id', classId).eq('child_id', childId));
  },
  async listAssignments(classId) {
    need(); const c = await sb();
    return must(await c.from('assignments').select('*').eq('class_id', classId).order('created_at', { ascending: false }));
  },
  async createAssignment({ classId, levelId, title, dueAt }) {
    need(); const c = await sb();
    return must(await c.from('assignments')
      .insert({ class_id: classId, level_id: levelId, title, due_at: dueAt || null }).select().single());
  },
  async deleteAssignment(id) {
    need(); const c = await sb();
    must(await c.from('assignments').delete().eq('id', id));
  },

  // ---- child / parent side ----
  async joinClass(code, childId) {
    need(); const c = await sb();
    return must(await c.rpc('join_class', { p_code: code, p_child: childId }));
  },
  async childClasses(childId) {
    need(); const c = await sb();
    return must(await c.from('class_members').select('class_id, classes(id, name)').eq('child_id', childId));
  },
  async homework(childId) {
    if (!isConfigured) return [];
    const c = await sb();
    const mem = must(await c.from('class_members').select('class_id').eq('child_id', childId));
    const ids = mem.map((m) => m.class_id);
    if (!ids.length) return [];
    return must(await c.from('assignments')
      .select('id, class_id, level_id, title, due_at, classes(name)').in('class_id', ids)
      .order('due_at', { ascending: true, nullsFirst: false }));
  },
  async anonSignIn() {
    need(); const c = await sb();
    const { error } = await c.auth.signInAnonymously();
    if (error) throw error;
  },
};
