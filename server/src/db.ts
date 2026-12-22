import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

export async function connectDb(uri: string): Promise<typeof mongoose> {
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  // Zajistí vytvoření indexů (TTL relací, unikátní e-maily…) ještě před obsluhou požadavků.
  await Promise.all(Object.values(conn.models).map((m) => m.syncIndexes()));
  return conn;
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
