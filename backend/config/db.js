const dns = require('dns');
const mongoose = require('mongoose');

let listenersAttached = false;

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    console.error(`MongoDB runtime error: ${err.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB connection lost. Mongoose will attempt to reconnect...');
  });

  mongoose.connection.on('reconnected', () => {
    console.log(`MongoDB reconnected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  });
};

const isSrvDnsError = (error) => {
  const msg = String(error?.message || '');
  return (
    error?.syscall === 'querySrv' ||
    msg.includes('querySrv') ||
    msg.includes('ETIMEOUT') ||
    msg.includes('ECONNREFUSED')
  );
};

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/gauaashray';

  if (typeof dns.setDefaultResultOrder === 'function') {
    dns.setDefaultResultOrder('ipv4first');
  }

  attachConnectionListeners();

  const connectOptions = {
    serverSelectionTimeoutMS: 10000,
    family: 4
  };

  try {
    const conn = await mongoose.connect(uri, connectOptions);
    console.log(`MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    // Windows / restrictive local DNS resolvers often time out on mongodb+srv SRV queries.
    // Retry once using public resolvers before surfacing the failure.
    if (uri.startsWith('mongodb+srv://') && isSrvDnsError(error)) {
      try {
        console.warn('Local SRV DNS lookup failed; retrying MongoDB connection with fallback DNS resolvers...');
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        const conn = await mongoose.connect(uri, connectOptions);
        console.log(`MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
        return conn;
      } catch (retryError) {
        console.error(`MongoDB Connection Error: ${retryError.message}`);
        console.error('Please verify your MONGODB_URI and network/Atlas IP access list.');
        throw retryError;
      }
    }

    console.error(`MongoDB Connection Error: ${error.message}`);
    console.error('Please verify your MONGODB_URI in backend/.env');
    throw error;
  }
};

module.exports = connectDB;
