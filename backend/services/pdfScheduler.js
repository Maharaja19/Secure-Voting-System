const logger = require("../utils/logger");
const Election = require("../models/Election");
const Voter = require("../models/Voter");
const Vote = require("../models/Vote"); // legacy (pre-migration) participation source
const VoterParticipation = require("../models/VoterParticipation");
const { tallyResults, countVotesCast } = require("./ballotService");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const { sendElectionResultsEmail } = require("../utils/emailService");
const { getUTCNow } = require("../utils/timeUtils");
const { getElectionStatus } = require("../utils/electionStatus");
const { buildPdfReport } = require("../utils/pdfGenerator");

/*
 * Auto-generate PDF report 5 minutes after resultTime
 * Uses atomic findOneAndUpdate lock to guarantee single execution.
 */

const scheduleReportGeneration = () => {
    logger.debug("\n=======================");
    logger.debug("SCHEDULE REPORT GENERATION CALLED");
    logger.debug("Stack Trace:", new Error().stack);
    logger.debug("=======================\n");

    // Check every minute for elections that need reports
    setInterval(async () => {
        try {
            const now = getUTCNow();
            const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
            
            // Find elections where:
            // 1. resultTime was 5+ minutes ago
            // 2. Report not yet generated
            const elections = await Election.find({
                resultTime: { $lte: fiveMinutesAgo },
                reportGenerated: false
            }).populate('createdBy', 'name');
            
            for (const election of elections) {
                // Comprehensive logging for debugging
                logger.info(`[Scheduler] Processing election:`, {
                    id: election._id,
                    name: election.name,
                    currentTime: now.toISOString(),
                    startTime: election.startTime.toISOString(),
                    endTime: election.endTime.toISOString(),
                    resultTime: election.resultTime.toISOString(),
                    computedStatus: getElectionStatus(election),
                    reportGenerated: election.reportGenerated || false,
                    resultsEmailSent: election.resultsEmailSent || false
                });

                // Defense-in-depth: verify computed status is actually RESULT_PUBLISHED
                // before acquiring the lock. This guards against clock skew or stale data.
                const computedStatus = getElectionStatus(election);
                if (computedStatus !== 'RESULT_PUBLISHED') {
                    logger.debug(`[PDF Scheduler] Skipping election ${election.name} — computed status is ${computedStatus}, not RESULT_PUBLISHED`);
                    continue;
                }

                // Atomic concurrency lock
                logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                logger.debug("FILE:", __filename);
                logger.debug("Stack Trace:", new Error().stack);
                logger.debug("UPDATE: Lock election for PDF generation");
                logger.debug("===================================\n");

                const lockedElection = await Election.findOneAndUpdate(
                    { _id: election._id, reportGenerated: false },
                    { $set: { reportGenerated: true } },
                    { new: true }
                ).populate('createdBy', 'name');

                if (lockedElection) {
                    try {
                        logger.info(`[PDF Scheduler] Locked election ${lockedElection.name} for PDF generation.`);
                        await generateReportForElection(lockedElection);
                    } catch (error) {
                        logger.error(`[PDF Scheduler] Failed generating report for election ${election._id}, releasing lock:`, error);

                        logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                        logger.debug("FILE:", __filename);
                        logger.debug("Stack Trace:", new Error().stack);
                        logger.debug("UPDATE: Release PDF generation lock on error");
                        logger.debug("===================================\n");

                        await Election.updateOne(
                            { _id: election._id },
                            { $set: { reportGenerated: false } }
                        );
                    }
                }
            }
        } catch (error) {
            logger.error("PDF Scheduler Error:", error);
        }
    }, 60000); // Run every minute
};

/**
 * Generate PDF report for a specific election
 */
const generateReportForElection = async (election) => {
    logger.debug("\n=======================");
    logger.debug("REPORT GENERATION CALLED");
    logger.debug("Election:", election?.name);
    logger.debug("Stack Trace:", new Error().stack);
    logger.debug("=======================\n");

    try {
        logger.debug(`Auto-generating report for election: ${election.name}`);
        
        // Get total voters count
        const totalVoters = await Voter.countDocuments({ electionId: election._id });
        
        // Get total votes cast using Vote collection as source of truth
        const totalVotes = await countVotesCast(election._id);
        
        // Calculate votes per candidate from Vote collection
        const voteCounts = await tallyResults(election._id);
        
        // Update election candidate counts based on Vote collection for accuracy
        for (const voteCount of voteCounts) {
            logger.debug("\n🚨 ELECTION UPDATE DETECTED");
            logger.debug("FILE:", __filename);
            logger.debug("Stack Trace:", new Error().stack);
            logger.debug("UPDATE: Update candidate vote counts");
            logger.debug("===================================\n");

            await Election.updateOne(
                {
                    _id: election._id,
                    "posts.postName": voteCount._id.post,
                    "posts.candidates.name": voteCount._id.candidate
                },
                {
                    $set: { "posts.$[p].candidates.$[c].votes": voteCount.count }
                },
                {
                    arrayFilters: [
                        { "p.postName": voteCount._id.post },
                        { "c.name": voteCount._id.candidate }
                    ]
                }
            );
        };
        
        // Ensure reports directory exists
        const reportsDir = path.join(__dirname, '../reports');
        if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
        }
        
        // Get voter participation roll
        const voters = await Voter.find({ electionId: election._id }).select('name rollNumber voterId email hasVoted');

        // Create PDF with professional margins
        const doc = new PDFDocument({
            margin: 50,
            size: 'A4',
            bufferPages: true
        });
        
        const fileName = `election_${election._id}_${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        const writeStream = fs.createWriteStream(filePath);
        doc.pipe(writeStream);
        await buildPdfReport(doc, election, voters, totalVoters, totalVotes, voteCounts);
        doc.end();

        await new Promise((resolve, reject) => {
            writeStream.on('finish', resolve);
            writeStream.on('error', reject);
        });

        
        // Update election with report path
        logger.debug("\n🚨 ELECTION UPDATE DETECTED");
        logger.debug("FILE:", __filename);
        logger.debug("Stack Trace:", new Error().stack);
        logger.debug("UPDATE: Set report path and mark generated");
        logger.debug("===================================\n");

        await Election.updateOne(
            { _id: election._id },
            { $set: { reportPath: `/reports/${fileName}`, reportGenerated: true } }
        );
        
        logger.info(`✓ Report generated successfully: ${fileName}`);
        
        // Note: Results emails are now sent independently via scheduleResultsEmails()
        
    } catch (error) {
        logger.error(`Error generating report for election ${election._id}:`, error);
        throw error;
    }
};

/**
 * Send professional election results email to all registered voters
 */
const sendResultsEmails = async (election) => {
    try {
        // Check if emails have already been sent
        if (election.resultsEmailSent) {
            logger.debug(`Results emails already sent for election: ${election.name}`);
            return;
        }

        logger.debug(`Sending results emails for election: ${election.name}`);
        
        // Get all voters registered for this election
        const voters = await Voter.find({ electionId: election._id });
        
        // Calculate election statistics
        const totalVoters = voters.length;
        
        // Get total votes cast using Vote collection as source of truth
        const totalVotes = await countVotesCast(election._id);
        
        // Calculate distinct voters from Vote collection
        const [participantIds, legacyVoterIds] = await Promise.all([
            VoterParticipation.distinct('voterId', { electionId: election._id }),
            Vote.distinct('voterId', { electionId: election._id })
        ]);
        const distinctVoters = [...new Set([...participantIds, ...legacyVoterIds].map(String))];
        
        const turnoutPercentage = totalVoters > 0 
            ? ((distinctVoters.length / totalVoters) * 100).toFixed(2) 
            : '0.00';

        const electionStats = {
            totalVoters,
            totalVotes,
            turnoutPercentage
        };
        
        // Send email to each voter
        let successCount = 0;
        let failCount = 0;
        
        for (const voter of voters) {
            try {
                await sendElectionResultsEmail(
                    voter.email,
                    voter.name,
                    election,
                    electionStats
                );
                successCount++;
            } catch (emailError) {
                logger.error(`Error sending results email to ${voter.email}:`, emailError);
                failCount++;
            }
        }
        
        // Lock is already acquired. If successCount is 0, release it.
        if (successCount > 0) {
            logger.info(`✓ Results emails sent: ${successCount} successful, ${failCount} failed`);
        } else {
            logger.error(`✗ Failed to send results emails for election: ${election.name}, releasing lock`);

            logger.debug("\n🚨 ELECTION UPDATE DETECTED");
            logger.debug("FILE:", __filename);
            logger.debug("Stack Trace:", new Error().stack);
            logger.debug("UPDATE: Release email lock on failure");
            logger.debug("===================================\n");

            await Election.updateOne(
                { _id: election._id },
                { $set: { resultsEmailSent: false } }
            );
        }
        
    } catch (error) {
        logger.error('Error in sendResultsEmails:', error);
    }
};

/**
 * Schedule sending of result emails when resultTime is reached
 * This runs independently of report generation
 */
const scheduleResultsEmails = () => {
    logger.debug("\n=======================");
    logger.debug("SCHEDULE RESULTS EMAILS CALLED");
    logger.debug("Stack Trace:", new Error().stack);
    logger.debug("=======================\n");

    // Check every minute for elections that need result emails sent
    setInterval(async () => {
        try {
            const now = getUTCNow();
            
            // Find elections where:
            // 1. resultTime has passed (currentTime >= resultTime)
            // 2. Results emails not yet sent
            const elections = await Election.find({
                resultTime: { $lte: now },
                resultsEmailSent: false
            }).populate('createdBy', 'name');
            
            for (const election of elections) {
                // Comprehensive logging for debugging
                logger.info(`[Scheduler] Processing election:`, {
                    id: election._id,
                    name: election.name,
                    currentTime: now.toISOString(),
                    startTime: election.startTime.toISOString(),
                    endTime: election.endTime.toISOString(),
                    resultTime: election.resultTime.toISOString(),
                    computedStatus: getElectionStatus(election),
                    reportGenerated: election.reportGenerated || false,
                    resultsEmailSent: election.resultsEmailSent || false
                });

                // Defense-in-depth: verify computed status is actually RESULT_PUBLISHED
                const computedStatus = getElectionStatus(election);
                if (computedStatus !== 'RESULT_PUBLISHED') {
                    logger.debug(`[Email Scheduler] Skipping election ${election.name} — computed status is ${computedStatus}, not RESULT_PUBLISHED`);
                    continue;
                }

                // Acquire lock atomically
                logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                logger.debug("FILE:", __filename);
                logger.debug("Stack Trace:", new Error().stack);
                logger.debug("UPDATE: Lock election for email sending");
                logger.debug("===================================\n");

                const lockedElection = await Election.findOneAndUpdate(
                    { _id: election._id, resultsEmailSent: false },
                    { $set: { resultsEmailSent: true } },
                    { new: true }
                ).populate('createdBy', 'name');

                if (lockedElection) {
                    try {
                        logger.info(`[Email Scheduler] Locked election: ${lockedElection.name} (resultTime: ${lockedElection.resultTime})`);
                        await sendResultsEmails(lockedElection);
                    } catch (error) {
                        logger.error(`[Email Scheduler] Error sending results emails for election ${election._id}, releasing lock:`, error);

                        logger.debug("\n🚨 ELECTION UPDATE DETECTED");
                        logger.debug("FILE:", __filename);
                        logger.debug("Stack Trace:", new Error().stack);
                        logger.debug("UPDATE: Release email lock on error (catch block)");
                        logger.debug("===================================\n");

                        await Election.updateOne(
                            { _id: election._id },
                            { $set: { resultsEmailSent: false } }
                        );
                    }
                }
            }
        } catch (error) {
            logger.error("Results Email Scheduler Error:", error);
        }
    }, 60000); // Run every minute
};

module.exports = {
    scheduleReportGeneration,
    generateReportForElection,
    scheduleResultsEmails
};
