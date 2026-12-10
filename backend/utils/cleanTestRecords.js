require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const connectDB = require('../config/db');
const User = require('../models/User');
const Gaushala = require('../models/Gaushala');
const Branch = require('../models/Branch');
const GaushalaApplication = require('../models/GaushalaApplication');
const RescueRequest = require('../models/RescueRequest');
const MedicalRequest = require('../models/MedicalRequest');
const SurrenderRequest = require('../models/SurrenderRequest');
const MedicalRecord = require('../models/MedicalRecord');
const Appointment = require('../models/Appointment');
const RequestAssignment = require('../models/RequestAssignment');
const Notification = require('../models/Notification');
const Cow = require('../models/Cow');

async function cleanTestRecords() {
  await connectDB();
  console.log('Connected to MongoDB for test cleanup...');

  // Collect test parent IDs first so dependent records can be cascaded cleanly
  const testUsers = await User.find(
    { $or: [{ phone: { $in: ['9999900001', '9999900002'] } }, { name: /^Test /i }] },
    '_id'
  ).lean();
  const testUserIds = testUsers.map((u) => u._id);

  const testGaushalas = await Gaushala.find(
    { $or: [{ registrationId: /TEST/i }, { name: /^Test /i }, { owner: { $in: testUserIds } }] },
    '_id'
  ).lean();
  const testGaushalaIds = testGaushalas.map((g) => g._id);

  const testMeds = await MedicalRequest.find(
    { $or: [{ requestId: /TEST/i }, { ownerName: /^Test /i }, { owner: { $in: testUserIds } }] },
    '_id'
  ).lean();
  const testMedIds = testMeds.map((m) => m._id);

  const testRescues = await RescueRequest.find(
    { $or: [{ trackingId: /TEST/i }, { reporterName: /^Test /i }, { reporter: { $in: testUserIds } }] },
    '_id'
  ).lean();
  const testRescueIds = testRescues.map((r) => r._id);

  const testSurrenders = await SurrenderRequest.find(
    { $or: [{ requestId: /TEST/i }, { ownerName: /^Test /i }, { owner: { $in: testUserIds } }] },
    '_id'
  ).lean();
  const testSurrenderIds = testSurrenders.map((s) => s._id);

  const uRes = await User.deleteMany({ _id: { $in: testUserIds } });
  const gRes = await Gaushala.deleteMany({ _id: { $in: testGaushalaIds } });
  const bRes = await Branch.deleteMany({
    $or: [{ name: /^Test /i }, { branchId: /TEST/i }, { gaushala: { $in: testGaushalaIds } }]
  });
  const appRes = await GaushalaApplication.deleteMany({
    $or: [{ gaushala: { $in: testGaushalaIds } }, { owner: { $in: testUserIds } }]
  });
  const rRes = await RescueRequest.deleteMany({ _id: { $in: testRescueIds } });
  const mRes = await MedicalRequest.deleteMany({ _id: { $in: testMedIds } });
  const sRes = await SurrenderRequest.deleteMany({ _id: { $in: testSurrenderIds } });
  const mrRes = await MedicalRecord.deleteMany({
    $or: [{ medicalRequestId: { $in: testMedIds } }, { gaushala: { $in: testGaushalaIds } }]
  });
  const apRes = await Appointment.deleteMany({
    $or: [{ medicalRequest: { $in: testMedIds } }, { gaushala: { $in: testGaushalaIds } }]
  });
  const raRes = await RequestAssignment.deleteMany({
    requestId: { $in: [...testRescueIds, ...testMedIds, ...testSurrenderIds] }
  });
  const nRes = await Notification.deleteMany({ recipient: { $in: testUserIds } });
  const cRes = await Cow.deleteMany({
    $or: [{ cowId: /TEST/i }, { name: /^Test/i }, { gaushala: { $in: testGaushalaIds } }]
  });

  // Also purge any dangling GaushalaApplication entries pointing to deleted records
  const allApps = await GaushalaApplication.find().populate('gaushala owner');
  const danglingAppIds = allApps.filter((a) => !a.gaushala || !a.owner).map((a) => a._id);
  const orphanAppRes = danglingAppIds.length
    ? await GaushalaApplication.deleteMany({ _id: { $in: danglingAppIds } })
    : { deletedCount: 0 };

  console.log('CLEANUP RESULTS:', {
    usersRemoved: uRes.deletedCount,
    gaushalasRemoved: gRes.deletedCount,
    branchesRemoved: bRes.deletedCount,
    applicationsRemoved: appRes.deletedCount + orphanAppRes.deletedCount,
    rescuesRemoved: rRes.deletedCount,
    medicalRemoved: mRes.deletedCount,
    surrendersRemoved: sRes.deletedCount,
    medicalRecordsRemoved: mrRes.deletedCount,
    appointmentsRemoved: apRes.deletedCount,
    assignmentsRemoved: raRes.deletedCount,
    notificationsRemoved: nRes.deletedCount,
    cowsRemoved: cRes.deletedCount
  });

  const remainingGaushalas = await Gaushala.find({}, 'name city state registrationId status');
  console.log('\nREMAINING REAL GAUSHALAS IN DATABASE:');
  remainingGaushalas.forEach((g) => {
    console.log(` - [${g.status}] ${g.name} (${g.city}, ${g.state}) - ${g.registrationId}`);
  });

  const remainingUsers = await User.find({}, 'name phone email role');
  console.log('\nREMAINING REAL USERS IN DATABASE:');
  remainingUsers.forEach((u) => {
    console.log(` - [${u.role}] ${u.name} (${u.phone}) ${u.email || ''}`);
  });

  process.exit(0);
}

cleanTestRecords().catch((err) => {
  console.error(err);
  process.exit(1);
});
