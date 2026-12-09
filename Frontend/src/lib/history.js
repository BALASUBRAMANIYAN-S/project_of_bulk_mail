import { deleteCampaign, getHistory, saveCampaign } from './api';

// Sent history: in MongoDB when the server has one, otherwise in this browser.
// (A server on Vercel without a database would forget it between requests.)
const KEY = 'bulkmail-history';

const readLocal = () => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const writeLocal = (list) => localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));

export const listSent = (database) => (database ? getHistory() : Promise.resolve(readLocal()));

export const addSent = async (database, record) => {
  if (database) return saveCampaign(record);
  const item = { ...record, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, createdAt: new Date().toISOString() };
  writeLocal([item, ...readLocal()]);
  return item;
};

export const removeSent = async (database, id) => {
  if (database) return deleteCampaign(id);
  writeLocal(readLocal().filter((c) => c.id !== id));
  return { ok: true };
};
