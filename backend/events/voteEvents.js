const eventBus = require('./eventBus');

// Event types for voting
const VOTE_EVENTS = {
  VOTE_CAST: 'vote.cast',
  VOTE_FAILED: 'vote.failed',
  VOTE_BATCH_CAST: 'vote.batch_cast',
  ELECTION_STARTED: 'election.started',
  ELECTION_ENDED: 'election.ended',
  ELECTION_RESULT_PUBLISHED: 'election.result_published'
};

// Vote events deliberately carry NO voter identity and NO candidate choice:
// subscribers (realtime dashboards, audit, analytics) only learn that ballots
// were cast for an election. Callers passing extra fields are ignored.

// Emit event when a vote is successfully cast
const emitVoteCast = (voteData) => {
  eventBus.emitWithMetadata(VOTE_EVENTS.VOTE_CAST, {
    electionId: voteData.electionId,
    postCount: voteData.postCount || 1,
    timestamp: new Date().toISOString()
  }, {
    source: 'voting_controller',
    severity: 'info'
  });
};

// Emit event when a vote fails
const emitVoteFailed = (errorData) => {
  eventBus.emitWithMetadata(VOTE_EVENTS.VOTE_FAILED, {
    electionId: errorData.electionId,
    error: errorData.error,
    timestamp: new Date().toISOString()
  }, {
    source: 'voting_controller',
    severity: 'error'
  });
};

// Emit event when batch votes are cast
const emitBatchVoteCast = (batchVoteData) => {
  eventBus.emitWithMetadata(VOTE_EVENTS.VOTE_BATCH_CAST, {
    electionId: batchVoteData.electionId,
    count: batchVoteData.postCount || 0,
    timestamp: new Date().toISOString()
  }, {
    source: 'voting_controller',
    severity: 'info'
  });
};

// Emit event when an election starts
const emitElectionStarted = (electionData) => {
  eventBus.emitWithMetadata(VOTE_EVENTS.ELECTION_STARTED, {
    electionId: electionData.id || electionData._id,
    name: electionData.name,
    startTime: electionData.startTime,
    timestamp: new Date().toISOString()
  }, {
    source: 'election_service',
    severity: 'info'
  });
};

// Emit event when an election ends
const emitElectionEnded = (electionData) => {
  eventBus.emitWithMetadata(VOTE_EVENTS.ELECTION_ENDED, {
    electionId: electionData.id || electionData._id,
    name: electionData.name,
    endTime: electionData.endTime,
    totalVotes: electionData.totalVotes || 0,
    timestamp: new Date().toISOString()
  }, {
    source: 'election_service',
    severity: 'info'
  });
};

// Emit event when election results are published
const emitElectionResultPublished = (electionData) => {
  eventBus.emitWithMetadata(VOTE_EVENTS.ELECTION_RESULT_PUBLISHED, {
    electionId: electionData.id || electionData._id,
    name: electionData.name,
    resultTime: electionData.resultTime,
    results: electionData.results || {},
    timestamp: new Date().toISOString()
  }, {
    source: 'reporting_service',
    severity: 'info'
  });
};

// Export all event emitters and event types
module.exports = {
  VOTE_EVENTS,
  emitVoteCast,
  emitVoteFailed,
  emitBatchVoteCast,
  emitElectionStarted,
  emitElectionEnded,
  emitElectionResultPublished
};