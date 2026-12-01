// One-time migration: give every user without a username one derived from their email.
// Usage: node --env-file=.env scripts/backfill-usernames.mjs
import mongoose from "mongoose";

const PATTERN = /^[a-z0-9_.]{3,20}$/;

function baseFromEmail(email) {
  let base = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 16);
  if (base.length < 3) base = (base + "user").slice(0, 16);
  return base;
}

await mongoose.connect(process.env.MONGODB_URI);
const users = mongoose.connection.db.collection("users");

const missing = await users.find({ $or: [{ username: { $exists: false } }, { username: null }, { username: "" }] }).toArray();
let updated = 0;

for (const user of missing) {
  const base = baseFromEmail(user.email);
  let candidate = base;
  for (let n = 1; await users.findOne({ username: candidate }); n++) candidate = `${base}${n}`;
  if (!PATTERN.test(candidate)) throw new Error(`Generated invalid username "${candidate}" for ${user._id}`);
  await users.updateOne({ _id: user._id }, { $set: { username: candidate } });
  console.log(`${user._id} -> @${candidate}`);
  updated++;
}

console.log(`Backfilled ${updated} of ${missing.length} users without a username.`);
await mongoose.disconnect();
