require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const Check = require('../src/modules/checks/check.model');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const explained = await Check.find({
    service: new mongoose.Types.ObjectId(process.argv[2]),
    checkedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  }).explain('executionStats');
  const plan = JSON.stringify(explained.queryPlanner.winningPlan);
  console.log(JSON.stringify({
    stage: plan.includes('IXSCAN') ? 'IXSCAN' : 'NOT_IXSCAN',
    nReturned: explained.executionStats.nReturned,
    totalDocsExamined: explained.executionStats.totalDocsExamined,
    totalKeysExamined: explained.executionStats.totalKeysExamined,
  }));
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
});
