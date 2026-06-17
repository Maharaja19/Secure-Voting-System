const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const RawElectionSchema = new mongoose.Schema({}, { strict: false, timestamps: true });
const RawElection = mongoose.model('RawElection', RawElectionSchema, 'elections');

async function verify() {
    await mongoose.connect(process.env.MONGO_URI);
    const elections = await RawElection.find({}).lean();
    const now = new Date();
    console.log('=== POST-FIX DB VERIFICATION ===');
    console.log('Server now:', now.toISOString(), '\n');
    elections.forEach(e => {
        const start = new Date(e.startTime);
        const end = new Date(e.endTime);
        const result = new Date(e.resultTime);
        let computed;
        if (now < start) computed = 'UPCOMING';
        else if (now < end) computed = 'ACTIVE';
        else if (now < result) computed = 'COMPLETED';
        else computed = 'RESULT_PUBLISHED';

        const statusInDB = e.status || 'NOT_STORED (correct)';
        console.log(e.name + ':');
        console.log('  computed   = ' + computed);
        console.log('  storedStatus = ' + statusInDB);
        console.log('  reportGenerated = ' + e.reportGenerated);
        console.log('  resultsEmailSent = ' + e.resultsEmailSent);
        console.log('');
    });
    await mongoose.connection.close();
}
verify().catch(console.error);
