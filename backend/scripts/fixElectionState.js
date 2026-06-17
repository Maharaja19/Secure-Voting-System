/**
 * fixElectionState.js - Direct MongoDB native fix for corrupted election state
 */
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

async function fix() {
    await mongoose.connect(process.env.MONGO_URI);
    const db = mongoose.connection.db;
    const elections = db.collection('elections');

    const now = new Date();
    console.log('Server now:', now.toISOString());

    const all = await elections.find({}).toArray();
    console.log('\nFound', all.length, 'elections\n');

    for (const e of all) {
        const resultTime = new Date(e.resultTime);
        const isPublished = now >= resultTime;

        const updateOps = {
            $unset: { status: '' }  // Always remove the stored status field
        };

        const fixes = [];

        // Reset reportGenerated if it was prematurely set
        if (!isPublished && e.reportGenerated === true) {
            updateOps.$set = updateOps.$set || {};
            updateOps.$set.reportGenerated = false;
            fixes.push('reportGenerated=false');
        }

        // Reset resultsEmailSent if it was prematurely set
        if (!isPublished && e.resultsEmailSent === true) {
            updateOps.$set = updateOps.$set || {};
            updateOps.$set.resultsEmailSent = false;
            fixes.push('resultsEmailSent=false');
        }

        await elections.updateOne({ _id: e._id }, updateOps);

        const statusLabel = isPublished ? 'RESULT_PUBLISHED' : (now >= new Date(e.endTime) ? 'COMPLETED' : (now >= new Date(e.startTime) ? 'ACTIVE' : 'UPCOMING'));
        console.log(`${e.name}: computed=${statusLabel}, removed status="${e.status || 'none'}"${fixes.length > 0 ? ', fixed: ' + fixes.join(', ') : ''}`);
    }

    // Final verification
    console.log('\n=== Final DB State ===');
    const final = await elections.find({}).toArray();
    final.forEach(e => {
        const resultTime = new Date(e.resultTime);
        const endTime = new Date(e.endTime);
        const startTime = new Date(e.startTime);
        let computed;
        if (now < startTime) computed = 'UPCOMING';
        else if (now < endTime) computed = 'ACTIVE';
        else if (now < resultTime) computed = 'COMPLETED';
        else computed = 'RESULT_PUBLISHED';

        console.log(`${e.name}: computed=${computed} | storedStatus=${e.status || 'NONE'} | reportGenerated=${e.reportGenerated} | resultsEmailSent=${e.resultsEmailSent}`);
    });

    await mongoose.connection.close();
    console.log('\nDone.');
}

fix().catch(err => {
    console.error(err);
    process.exit(1);
});
