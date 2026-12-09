// The Gmail login is kept only in this browser (localStorage), as asked.
// It is sent to the BulkMail backend with each send and is not saved there.
const KEY = 'bulkmail-gmail';

export const loadGmail = () => {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) || 'null');
    return g && g.user && g.pass ? { user: String(g.user), pass: String(g.pass), name: String(g.name || '') } : null;
  } catch {
    return null;
  }
};

export const saveGmail = (g) => localStorage.setItem(KEY, JSON.stringify({ user: g.user.trim(), pass: g.pass.replace(/\s+/g, ''), name: (g.name || '').trim() }));

export const clearGmail = () => localStorage.removeItem(KEY);
