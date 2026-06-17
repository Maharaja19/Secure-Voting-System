/**
 * repairElectionStatus.js
 * 
 * One-time migration script to fix elections with stale `status` field values
 * caused by the old statusScheduler.js.
 * 
 * Actions:
 * 1. Unsets the `status` field from all elections (it is now computed dynamically)
 * 2. Resets `reportGenerated = false` for elections where resultTime has NOT yet passed
 * 3. Resets `resultsEmailSent = false` for elections where resultTime has NOT yet passed
 * 
 * Safe to run multiple times (idempotent).
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const ElectionSchema = new mongoose.Schema({
    name: String,
    startTime: Date,
    endTime: Date,
    resultTime: Date,
    reportGenerated: { type: Boolean, default: false },
    resultsEmailSent: { type: Boolean, default: false },
    status: String // keep for reading only — we'll unset it
}, { strict: false, timestamps: true });

const Election = mongoose.model('Election', ElectionSchema);

async function repairElections() {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const now = new Date();
    const allElections = await Election.find({}).lean();

    console.log(`\nFound ${allElections.length} elections to audit\n`);

    let fixedStatus = 0;
    let fixedReportGenerated = 0;
    let fixedResultsEmailSent = 0;

    for (const election of allElections) {
        const startTime = new Date(election.startTime);
        const endTime = new Date(election.endTime);
        const resultTime = new Date(election.resultTime);

        // Compute what the status SHOULD be right now
        let computedStatus;
        if (now < startTime) computedStatus = 'UPCOMING';
        else if (now >= startTime && now < endTime) computedStatus = 'ACTIVE';
        else if (now >= endTime && now < resultTime) computedStatus = 'COMPLETED';
        else computedStatus = 'RESULT_PUBLISHED';

        const isPublished = computedStatus === 'RESULT_PUBLISHED';
        const updates = {};

        // 1. Always unset the stored status field — it should never be stored
        updates['$unset'] = { status: '' };

        // 2. If election is NOT yet RESULT_PUBLISHED, reset reportGenerated if it was incorrectly set
        if (!isPublished && election.reportGenerated === true) {
            updates['$set'] = updates['$set'] || {};
            updates['$set'].reportGenerated = false;
            fixedReportGenerated++;
            console.log(`  ✗ RESET reportGenerated on "${election.name}" (computed: ${computedStatus}, resultTime: ${election.resultTime})`);
        }

        // 3. If election is NOT yet RESULT_PUBLISHED, reset resultsEmailSent if it was incorrectly set
        if (!isPublished && election.resultsEmailSent === true) {
            updates['$set'] = updates['$set'] || {};
            updates['$set'].resultsEmailSent = false;
            fixedResultsEmailSent++;
            console.log(`  ✗ RESET resultsEmailSent on "${election.name}" (computed: ${computedStatus}, resultTime: ${election.resultTime})`);
        }

        // Apply all updates
        await Election.updateOne({ _id: election._id }, updates);

        if (election.status) {
            fixedStatus++;
            console.log(`  ✓ Removed stored status="${election.status}" from "${election.name}" (computed: ${computedStatus})`);
        }
    }

    console.log('\n=== Repair Summary ===');
    console.log(`Elections audited:          ${allElections.length}`);
    console.log(`status field removed:       ${fixedStatus}`);
    console.log(`reportGenerated reset:      ${fixedReportGenerated}`);
    console.log(`resultsEmailSent reset:     ${fixedResultsEmailSent}`);

    // Final state verification
    console.log('\n=== Post-Repair State ===');
    const finalElections = await Election.find({}).lean();
    finalElections.forEach(e => {
        const startTime = new Date(e.startTime);
        const endTime = new Date(e.endTime);
        const resultTime = new Date(e.resultTime);
        let computedStatus;
        if (now < startTime) computedStatus = 'UPCOMING';
        else if (now >= startTime && now < endTime) computedStatus = 'ACTIVE';
        else if (now >= endTime && now < resultTime) computedStatus = 'COMPLETED';
        else computedStatus = 'RESULT_PUBLISHED';

        console.log(`  "${e.name}" → computed:${computedStatus} | storedStatus:${e.status || 'NONE (correct)'} | reportGenerated:${e.reportGenerated} | resultsEmailSent:${e.resultsEmailSent}`);
    });

    await mongoose.connection.close();
    console.log('\nDone. Database connection closed.');
}

repairElections().catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
});
