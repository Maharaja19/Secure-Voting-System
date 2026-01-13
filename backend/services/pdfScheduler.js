const Election = require("../models/Election");
const Student = require("../models/Student");
const Vote = require("../models/Vote");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const { sendElectionResultsEmail } = require("../utils/emailService");
const { getISTNow } = require("../utils/timeUtils");

/**
 * Auto-generate PDF report 5 minutes after resultTime
 */
const scheduleReportGeneration = () => {
    // Check every minute for elections that need reports
    setInterval(async () => {
        try {
            const now = getISTNow();
            const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
            
            // Update election statuses based on time
            await updateElectionStatuses(now);
            
            // Find elections where:
            // 1. resultTime was 5+ minutes ago
            // 2. Report not yet generated
            const elections = await Election.find({
                resultTime: { $lte: fiveMinutesAgo },
                reportGenerated: false
            }).populate('createdBy', 'name');
            
            for (const election of elections) {
                await generateReportForElection(election);
            }
        } catch (error) {
            console.error("PDF Scheduler Error:", error);
        }
    }, 60000); // Run every minute
};

/**
 * Update election statuses based on current time
 */
const updateElectionStatuses = async (now) => {
    try {
        // Update elections that should be LIVE
        await Election.updateMany(
            {
                status: 'UPCOMING',
                startTime: { $lte: now },
                endTime: { $gte: now }
            },
            { $set: { status: 'LIVE' } }
        );
        
        // Update elections that have COMPLETED
        await Election.updateMany(
            {
                status: { $in: ['UPCOMING', 'LIVE'] },
                endTime: { $lte: now },
                resultTime: { $gte: now }
            },
            { $set: { status: 'COMPLETED' } }
        );
        
        // Update elections that have RESULT_PUBLISHED
        await Election.updateMany(
            {
                status: { $in: ['UPCOMING', 'LIVE', 'COMPLETED'] },
                resultTime: { $lte: now }
            },
            { $set: { status: 'RESULT_PUBLISHED' } }
        );
    } catch (error) {
        console.error("Error updating election statuses:", error);
    }
};

/**
 * Generate PDF report for a specific election
 */
const generateReportForElection = async (election) => {
    try {
        console.log(`Auto-generating report for election: ${election.name}`);
        
        // Get total voters count
        const totalVoters = await Student.countDocuments({ electionId: election._id });
        
        // Get total votes cast using Vote collection as source of truth
        const totalVotes = await Vote.countDocuments({ electionId: election._id });
        
        // Calculate votes per candidate from Vote collection
        const voteCounts = await Vote.aggregate([
            { $match: { electionId: election._id } },
            { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } }
        ]);
        
        // Update election candidate counts based on Vote collection for accuracy
        for (const voteCount of voteCounts) {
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
        
        // Create PDF with professional margins
        const doc = new PDFDocument({
            margin: 50,
            size: 'A4'
        });
        
        const fileName = `election_${election._id}_${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        const writeStream = fs.createWriteStream(filePath);
        
        doc.pipe(writeStream);
        
        // ============================================
        // 1. COVER / HEADER SECTION
        // ============================================
        doc.fontSize(18)
           .font('Helvetica-Bold')
           .fillColor('#1e293b')
           .text('Secure Campus Voting System', { align: 'center' });
        
        doc.moveDown(0.5);
        
        doc.fontSize(22)
           .font('Helvetica-Bold')
           .fillColor('#0f172a')
           .text('Official Election Result Report', { align: 'center' });
        
        doc.moveDown(1);
        
        // Horizontal divider line
        doc.moveTo(50, doc.y)
           .lineTo(545, doc.y)
           .strokeColor('#cbd5e1')
           .lineWidth(1)
           .stroke();
        
        doc.moveDown(1.5);
        
        // Election name and code
        doc.fontSize(16)
           .font('Helvetica-Bold')
           .fillColor('#1e293b')
           .text(election.name, { align: 'center' });
        
        doc.moveDown(0.3);
        
        doc.fontSize(11)
           .font('Helvetica')
           .fillColor('#64748b')
           .text(`Election Code: ${election.referralCode}`, { align: 'center' });
        
        doc.moveDown(0.5);
        
        doc.fontSize(9)
           .font('Helvetica')
           .fillColor('#94a3b8')
           .text(`Report Generated: ${new Date().toLocaleString('en-IN', { 
               year: 'numeric', 
               month: 'long', 
               day: 'numeric', 
               hour: '2-digit', 
               minute: '2-digit',
               timeZone: 'Asia/Kolkata'
           })}`, { align: 'center' });
        
        doc.moveDown(2);

        // ============================================
        // 2. ELECTION SUMMARY SECTION
        // ============================================
        doc.fontSize(14)
           .font('Helvetica-Bold')
           .fillColor('#1e293b')
           .text('Election Summary', { align: 'left' });
        
        doc.moveDown(0.8);
        
        // Summary box with light background
        const summaryStartY = doc.y;
        const summaryBoxHeight = 140;
        
        // Draw light background box
        doc.rect(50, summaryStartY, 495, summaryBoxHeight)
           .fillColor('#f8fafc')
           .fill()
           .strokeColor('#e2e8f0')
           .lineWidth(0.5)
           .stroke();
        
        // Summary content
        const summaryLeft = 60;
        const summaryRight = 300;
        let summaryY = summaryStartY + 15;
        const lineHeight = 18;
        
        doc.fontSize(10)
           .font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Election Name:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(election.name, summaryRight, summaryY);
        summaryY += lineHeight;
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Election Code:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(election.referralCode, summaryRight, summaryY);
        summaryY += lineHeight;
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Start Time:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(new Date(election.startTime).toLocaleString('en-IN', { 
               year: 'numeric', 
               month: 'short', 
               day: 'numeric', 
               hour: '2-digit', 
               minute: '2-digit',
               timeZone: 'Asia/Kolkata'
           }), summaryRight, summaryY);
        summaryY += lineHeight;
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('End Time:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(new Date(election.endTime).toLocaleString('en-IN', { 
               year: 'numeric', 
               month: 'short', 
               day: 'numeric', 
               hour: '2-digit', 
               minute: '2-digit',
               timeZone: 'Asia/Kolkata'
           }), summaryRight, summaryY);
        summaryY += lineHeight;
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Result Publication Time:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(new Date(election.resultTime).toLocaleString('en-IN', { 
               year: 'numeric', 
               month: 'short', 
               day: 'numeric', 
               hour: '2-digit', 
               minute: '2-digit',
               timeZone: 'Asia/Kolkata'
           }), summaryRight, summaryY);
        summaryY += lineHeight;
        
        const turnout = totalVoters > 0 ? ((totalVotes / totalVoters) * 100).toFixed(2) : '0.00';
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Total Eligible Voters:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(totalVoters.toString(), summaryRight, summaryY);
        summaryY += lineHeight;
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Total Votes Cast:', summaryLeft, summaryY);
        doc.font('Helvetica')
           .fillColor('#1e293b')
           .text(totalVotes.toString(), summaryRight, summaryY);
        summaryY += lineHeight;
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Turnout Percentage:', summaryLeft, summaryY);
        doc.font('Helvetica-Bold')
           .fillColor('#059669')
           .text(`${turnout}%`, summaryRight, summaryY);
        
        doc.y = summaryStartY + summaryBoxHeight + 20;

        // ============================================
        // 3. RESULTS BY POSITION (MOST IMPORTANT)
        // ============================================
        doc.fontSize(14)
           .font('Helvetica-Bold')
           .fillColor('#1e293b')
           .text('Results by Position', { align: 'left' });
        
        doc.moveDown(1);

        // For each post
        election.posts.forEach((post, index) => {
            // Check if we need a new page
            if (doc.y > 700) {
                doc.addPage();
            }
            
            // Post name as section heading
            doc.fontSize(13)
               .font('Helvetica-Bold')
               .fillColor('#1e293b')
               .text(`${index + 1}. ${post.postName}`);
            
            doc.moveDown(0.8);
            
            // Sort candidates by votes (descending)
            const sortedCandidates = [...post.candidates].sort((a, b) => b.votes - a.votes);
            
            // Winner section - highlighted
            if (sortedCandidates.length > 0 && sortedCandidates[0].votes > 0) {
                const winner = sortedCandidates[0];
                
                // Winner box with highlight
                const winnerBoxY = doc.y;
                doc.rect(50, winnerBoxY, 495, 35)
                   .fillColor('#f0fdf4')
                   .fill()
                   .strokeColor('#86efac')
                   .lineWidth(1.5)
                   .stroke();
                
                doc.fontSize(12)
                   .font('Helvetica-Bold')
                   .fillColor('#059669')
                   .text('✓ WINNER', 60, winnerBoxY + 10);
                
                doc.fontSize(14)
                   .font('Helvetica-Bold')
                   .fillColor('#1e293b')
                   .text(winner.name, 60, winnerBoxY + 25);
                
                doc.fontSize(11)
                   .font('Helvetica')
                   .fillColor('#64748b')
                   .text(`${winner.votes} votes`, 450, winnerBoxY + 25);
                
                doc.y = winnerBoxY + 45;
                doc.moveDown(0.5);
            }
            
            // Vote breakdown table
            if (sortedCandidates.length > 1) {
                doc.fontSize(10)
                   .font('Helvetica-Bold')
                   .fillColor('#475569')
                   .text('Vote Breakdown:', 60);
                
                doc.moveDown(0.3);
                
                // Table header
                const tableStartY = doc.y;
                doc.fontSize(9)
                   .font('Helvetica-Bold')
                   .fillColor('#64748b')
                   .text('Candidate Name', 60, tableStartY);
                doc.text('Votes Received', 450, tableStartY);
                
                // Table line
                doc.moveTo(60, tableStartY + 12)
                   .lineTo(545, tableStartY + 12)
                   .strokeColor('#e2e8f0')
                   .lineWidth(0.5)
                   .stroke();
                
                doc.y = tableStartY + 15;
                
                // Table rows
                let y = doc.y;

                sortedCandidates.forEach((candidate) => {
                    if (y > 750) {
                        doc.addPage();
                        y = 50;
                    }

                    doc.fontSize(9)
                    .font('Helvetica')
                    .fillColor('#1e293b')
                    .text(candidate.name, 60, y, { width: 300, align: 'left' });

                    doc.text(candidate.votes.toString(), 420, y, { width: 100, align: 'right' });

                    y += 15;
                });

                doc.y = y;
                
                doc.moveDown(0.5);
            }
            
            // Total votes for this post
            const totalPostVotes = sortedCandidates.reduce((sum, c) => sum + c.votes, 0);
            doc.fontSize(9)
               .font('Helvetica-Bold')
               .fillColor('#64748b')
               .text(`Total Votes for this Position: ${totalPostVotes}`, { align: 'right' });
            
            doc.moveDown(1.5);
        });

        // ============================================
        // 4. STATISTICS & INSIGHTS SECTION
        // ============================================
        if (doc.y > 650) {
            doc.addPage();
        }
        
        doc.moveDown(1);
        doc.fontSize(14)
           .font('Helvetica-Bold')
           .fillColor('#1e293b')
           .text('Statistics & Insights', { align: 'left' });
        
        doc.moveDown(0.8);
        
        const statsBoxY = doc.y;
        doc.rect(50, statsBoxY, 495, 80)
           .fillColor('#f8fafc')
           .fill()
           .strokeColor('#e2e8f0')
           .lineWidth(0.5)
           .stroke();
        
        const statsY = statsBoxY + 15;
        doc.fontSize(10)
           .font('Helvetica-Bold')
           .fillColor('#475569')
           .text(`Total Number of Posts: ${election.posts.length}`, 60, statsY);
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text(`Contested Positions: ${election.posts.filter(p => p.candidates.length > 1).length}`, 60, statsY + 18);
        
        doc.font('Helvetica-Bold')
           .fillColor('#475569')
           .text(`Overall Participation: ${turnout}%`, 60, statsY + 36);
        
        doc.font('Helvetica')
           .fillColor('#64748b')
           .text('All votes were securely recorded and verified.', 60, statsY + 54);
        
        doc.y = statsBoxY + 100;

        // ============================================
        // 5. FOOTER SECTION
        // ============================================
        doc.moveDown(2);
        
        // Divider line
        doc.moveTo(50, doc.y)
           .lineTo(545, doc.y)
           .strokeColor('#cbd5e1')
           .lineWidth(1)
           .stroke();
        
        doc.moveDown(1);
        
        doc.fontSize(9)
           .font('Helvetica')
           .fillColor('#64748b')
           .text('This is a system-generated official election report.', { align: 'center' });
        
        doc.moveDown(0.3);
        
        doc.fontSize(9)
           .font('Helvetica')
           .fillColor('#64748b')
           .text('All votes were securely recorded and verified.', { align: 'center' });
        
        doc.moveDown(0.3);
        
        doc.fontSize(9)
           .font('Helvetica-Bold')
           .fillColor('#475569')
           .text('Generated by: Secure Campus Voting System', { align: 'center' });
        
        // Finalize PDF
        doc.end();
        
        // Wait for file to be written
        await new Promise((resolve, reject) => {
            writeStream.on('finish', resolve);
            writeStream.on('error', reject);
        });
        
        // Update election with report path
        election.reportPath = `/reports/${fileName}`;
        election.reportGenerated = true;
        await election.save();
        
        console.log(`✓ Report generated successfully: ${fileName}`);
        
        // Note: Results emails are now sent independently via scheduleResultsEmails()
        
    } catch (error) {
        console.error(`Error generating report for election ${election._id}:`, error);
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
            console.log(`Results emails already sent for election: ${election.name}`);
            return;
        }

        console.log(`Sending results emails for election: ${election.name}`);
        
        // Get all students registered for this election
        const students = await Student.find({ electionId: election._id });
        
        // Calculate election statistics
        const totalVoters = students.length;
        
        // Get total votes cast using Vote collection as source of truth
        const totalVotes = await Vote.countDocuments({ electionId: election._id });
        
        // Calculate distinct voters from Vote collection
        const distinctVoters = await Vote.distinct('studentId', { electionId: election._id });
        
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
        
        for (const student of students) {
            try {
                await sendElectionResultsEmail(
                    student.email,
                    student.name,
                    election,
                    electionStats
                );
                successCount++;
            } catch (emailError) {
                console.error(`Error sending results email to ${student.email}:`, emailError);
                failCount++;
            }
        }
        
        // Mark emails as sent only if at least one email was sent successfully
        if (successCount > 0) {
            election.resultsEmailSent = true;
            await election.save();
            console.log(`✓ Results emails sent: ${successCount} successful, ${failCount} failed`);
        } else {
            console.error(`✗ Failed to send results emails for election: ${election.name}`);
        }
        
    } catch (error) {
        console.error('Error in sendResultsEmails:', error);
    }
};

/**
 * Schedule sending of result emails when resultTime is reached
 * This runs independently of report generation
 */
const scheduleResultsEmails = () => {
    // Check every minute for elections that need result emails sent
    setInterval(async () => {
        try {
            const now = getISTNow();
            
            // Find elections where:
            // 1. resultTime has passed (currentTime >= resultTime)
            // 2. Results emails not yet sent
            // 3. Election status is COMPLETED or RESULT_PUBLISHED
            const elections = await Election.find({
                resultTime: { $lte: now },
                resultsEmailSent: false,
                status: { $in: ['COMPLETED', 'RESULT_PUBLISHED'] }
            }).populate('createdBy', 'name');
            
            for (const election of elections) {
                console.log(`Scheduling result emails for election: ${election.name} (resultTime: ${election.resultTime})`);
                await sendResultsEmails(election);
            }
        } catch (error) {
            console.error("Results Email Scheduler Error:", error);
        }
    }, 60000); // Run every minute
};

module.exports = {
    scheduleReportGeneration,
    generateReportForElection,
    scheduleResultsEmails
};
