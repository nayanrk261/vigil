const cron = require('node-cron');
const Service = require('../modules/services/service.model');
const { runCheck } = require('../modules/checks/check.service');

let task = null;
let isRunning = false;

function dueFilter(now) {
  return {
    active: true,
    $or: [
      { lastCheckedAt: { $exists: false } },
      { lastCheckedAt: null },
      {
        $expr: {
          $lte: [
            {
              $ifNull: [
                { $add: ['$lastCheckedAt', { $multiply: ['$intervalSec', 1000] }] },
                new Date(0),
              ],
            },
            now,
          ],
        },
      },
    ],
  };
}

async function tick() {
  if (isRunning) {
    return;
  }

  isRunning = true;
  try {
    const now = new Date();
    const dueServices = await Service.find(dueFilter(now));

    for (let index = 0; index < dueServices.length; index += 10) {
      const batch = dueServices.slice(index, index + 10);
      const claimed = await Promise.all(
        batch.map((service) =>
          Service.findOneAndUpdate(
            { _id: service._id, ...dueFilter(now) },
            { $set: { lastCheckedAt: now } },
            { returnDocument: 'after' }
          )
        )
      );
      await Promise.allSettled(claimed.filter(Boolean).map((service) => runCheck(service)));
    }
  } catch (error) {
    console.error(`Service scheduler tick failed: ${error.message}`);
  } finally {
    isRunning = false;
  }
}

function start() {
  if (process.env.NODE_ENV === 'test' || task) {
    return task;
  }

  task = cron.schedule('*/10 * * * * *', () => {
    tick().catch((error) => {
      console.error(`Service scheduler tick failed: ${error.message}`);
    });
  });
  return task;
}

function stop() {
  if (task) {
    task.stop();
    task = null;
  }
}

module.exports = {
  start,
  stop,
  tick,
};
