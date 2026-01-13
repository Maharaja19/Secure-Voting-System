const { EventEmitter } = require('events');

// Create a singleton event bus instance
class EventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(15); // Set appropriate limit for listeners
  }

  // Method to emit events with additional metadata
  emitWithMetadata(eventName, data, metadata = {}) {
    const eventPayload = {
      eventName,
      data,
      metadata: {
        timestamp: new Date().toISOString(),
        ...metadata
      }
    };

    console.log(`Event emitted: ${eventName}`, eventPayload.metadata);
    return this.emit(eventName, eventPayload);
  }

  // Subscribe to events with error handling
  subscribe(event, listener) {
    this.on(event, (payload) => {
      try {
        listener(payload);
      } catch (error) {
        console.error(`Error in ${event} listener:`, error);
      }
    });
  }

  // Subscribe once with error handling
  subscribeOnce(event, listener) {
    this.once(event, (payload) => {
      try {
        listener(payload);
      } catch (error) {
        console.error(`Error in ${event} one-time listener:`, error);
      }
    });
  }
}

// Create and export the singleton instance
const eventBus = new EventBus();

module.exports = eventBus;