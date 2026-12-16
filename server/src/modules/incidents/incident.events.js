const EventEmitter = require('node:events');

const incidentEvents = new EventEmitter();

incidentEvents.safeEmit = function safeEmit(name, incident) {
	try {
		incidentEvents.emit(name, incident);
		return true;
	} catch (error) {
		console.error(`Incident event listener failed for ${name}: ${error.message}`);
		return false;
	}
};

module.exports = incidentEvents;
