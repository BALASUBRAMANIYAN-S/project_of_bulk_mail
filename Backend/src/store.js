// Send history. Saved in MongoDB when it is connected, otherwise kept in memory.
const mongoose = require('mongoose');
const config = require('./config');

const campaignSchema = new mongoose.Schema(
  {
    subject: { type: String, required: true },
    message: { type: String, required: true },
    sender: { type: String, default: '' },
    status: { type: String, enum: ['sending', 'done', 'failed'], default: 'sending' },
    dryRun: { type: Boolean, default: false },
    total: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    failed: [{ email: String, error: String, _id: false }],
    finishedAt: Date,
  },
  { timestamps: true },
);

const Campaign = mongoose.model('Campaign', campaignSchema, 'campaigns');

const memory = []; // newest first, used when there is no database
const MEMORY_LIMIT = 50;

const dbReady = () => mongoose.connection.readyState === 1;

const connect = async () => {
  if (!config.mongoUri) {
    console.log('No MONGODB_URI: send history is kept in memory only.');
    return;
  }
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
    console.log('Connected to MongoDB.');
  } catch (err) {
    console.error(`Could not connect to MongoDB (${err.message}). Send history is kept in memory only.`);
  }
};

const toPlain = (doc) => {
  const o = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    id: String(o._id || o.id),
    subject: o.subject,
    message: o.message,
    sender: o.sender || '',
    status: o.status,
    dryRun: Boolean(o.dryRun),
    total: o.total,
    sent: o.sent,
    failed: o.failed || [],
    createdAt: o.createdAt,
    finishedAt: o.finishedAt || null,
  };
};

const saveCampaign = async (data) => {
  if (dbReady()) {
    try {
      return toPlain(await Campaign.create(data));
    } catch (err) {
      console.error('Could not save to MongoDB:', err.message);
    }
  }
  const item = { ...data, id: new mongoose.Types.ObjectId().toString(), createdAt: new Date() };
  memory.unshift(item);
  memory.length = Math.min(memory.length, MEMORY_LIMIT);
  return toPlain(item);
};

const updateCampaign = async (id, changes) => {
  const item = memory.find((c) => c.id === id);
  if (item) return Object.assign(item, changes);
  if (dbReady()) {
    try {
      await Campaign.updateOne({ _id: id }, changes);
    } catch (err) {
      console.error('Could not update MongoDB:', err.message);
    }
  }
  return null;
};

const listCampaigns = async (limit = 30) => {
  const fromMemory = memory.slice(0, limit).map(toPlain);
  if (!dbReady()) return fromMemory;
  try {
    const docs = await Campaign.find().sort({ createdAt: -1 }).limit(limit);
    return [...fromMemory, ...docs.map(toPlain)].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
  } catch {
    return fromMemory;
  }
};

const deleteCampaign = async (id) => {
  const index = memory.findIndex((c) => c.id === id);
  if (index >= 0) {
    memory.splice(index, 1);
    return true;
  }
  if (!dbReady() || !mongoose.isValidObjectId(id)) return false;
  const res = await Campaign.deleteOne({ _id: id });
  return res.deletedCount > 0;
};

module.exports = { connect, dbReady, saveCampaign, updateCampaign, listCampaigns, deleteCampaign };
