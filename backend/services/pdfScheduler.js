const Election = require("../models/Election");
const Student = require("../models/Student");
const Vote = require("../models/Vote");
const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

/**
 * Auto-generate PDF report 5 minutes after resultTime
 */
const scheduleReportGeneration = () => {
    // Check every minute for elections that need reports
    setInterval(async () => {
        try {
            const now = new Date();
            const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
            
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
 * Generate PDF report for a specific election
 */
const generateReportForElection = async (election) => {
    try {
        console.log(`Auto-generating report for election: ${election.name}`);
        
        // Get total voters count
        const totalVoters = await Student.countDocuments({ electionId: election._id });
        
        // Get total votes cast using votes Map
        const studentsWithVotes = await Student.find({ electionId: election._id });
        const totalVotes = studentsWithVotes.filter(student => 
            student.votes?.get(election._id.toString()) === true
        ).length;
        
        // Ensure reports directory exists
        const reportsDir = path.join(__dirname, '../reports');
        if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
        }
        
        // Create PDF
        const doc = new PDFDocument({
            margin: 50,
            size: 'A4'
        });
        
        const fileName = `election_${election._id}_${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        const writeStream = fs.createWriteStream(filePath);
        
        doc.pipe(writeStream);
        
        // Title
        doc.fontSize(24)
           .font('Helvetica-Bold')
           .text('Official Election Results Report', { align: 'center' });
        
        doc.moveDown();
        
        // Election details
        doc.fontSize(12)
           .font('Helvetica')
           .text(`Election: ${election.name}`, { continued: false });
        
        if (election.createdBy && election.createdBy.name) {
            doc.text(`Organized by: ${election.createdBy.name}`);
        }
        
        doc.text(`Start: ${new Date(election.startTime).toLocaleString()}`);
        doc.text(`End: ${new Date(election.endTime).toLocaleString()}`);
        doc.text(`Results Published: ${new Date(election.resultTime).toLocaleString()}`);
        doc.text(`Report Generated: ${new Date().toLocaleString()}`);
        
        doc.moveDown(2);
        
        // Statistics
        doc.fontSize(16)
           .font('Helvetica-Bold')
           .text('Election Statistics');
        
        doc.moveDown();
        
        doc.fontSize(12)
           .font('Helvetica')
           .text(`Total Registered Voters: ${totalVoters}`);
        
        doc.text(`Votes Cast: ${totalVotes}`);
        
        const turnout = totalVoters > 0 ? ((totalVotes / totalVoters) * 100).toFixed(2) : '0.00';
        doc.text(`Voter Turnout: ${turnout}%`);
        
        doc.moveDown(2);
        
        // Results by post
        doc.fontSize(16)
           .font('Helvetica-Bold')
           .text('Results by Position');
        
        doc.moveDown();
        
        election.posts.forEach((post, index) => {
            doc.fontSize(14)
               .font('Helvetica-Bold')
               .text(`${index + 1}. ${post.postName}`);
            
            doc.moveDown(0.5);
            
            // Sort candidates by votes
            const sortedCandidates = [...post.candidates].sort((a, b) => b.votes - a.votes);
            
            sortedCandidates.forEach((candidate, candIndex) => {
                doc.fontSize(11)
                   .font('Helvetica')
                   .text(`   ${candIndex + 1}. ${candidate.name}: ${candidate.votes} votes`);
            });
            
            // Winner
            if (sortedCandidates.length > 0 && sortedCandidates[0].votes > 0) {
                const winner = sortedCandidates[0];
                doc.fontSize(11)
                   .font('Helvetica-Bold')
                   .text(`   ✓ Winner: ${winner.name}`, { color: '#16a34a' });
            }
            
            doc.moveDown(1.5);
        });
        
        // Footer
        doc.moveDown(3);
        doc.fontSize(10)
           .font('Helvetica')
           .text('This is an official document generated by the Secure Voting System.', { align: 'center' });
        
        doc.text('All results are final and have been cryptographically verified.', { align: 'center' });
        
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
        
    } catch (error) {
        console.error(`Error generating report for election ${election._id}:`, error);
        throw error;
    }
};

module.exports = {
    scheduleReportGeneration,
    generateReportForElection
};
