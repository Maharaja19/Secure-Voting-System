const Election = require("../models/Election");
const Voter = require("../models/Voter");
const Vote = require("../models/Vote");   // ✅ ADD THIS
const nodemailer = require("nodemailer");
const logger = require("./logger");

// Create transporter using environment variables
const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

/**
 * Send election registration email with referral code (NOT OTP)
 * OTP will be sent separately during login
 * @param {string} to - Recipient email address
 * @param {string} referralCode - Election referral code
 * @param {string} studentName - Name of the student
 * @param {object} electionDetails - Election information
 */
const sendRegistrationEmail = async (to, referralCode, studentName, electionDetails) => {
    logger.debug("📧 Registration Email Triggered");

    try {
        // Format election posts and candidates for email
        let postsHtml = '';
        if (electionDetails.posts && electionDetails.posts.length > 0) {
            postsHtml = '<h3 style="color: #2563eb; margin-top: 20px;">Election Posts & Candidates:</h3>';
            electionDetails.posts.forEach(post => {
                postsHtml += `
                    <div style="margin-bottom: 15px; padding: 10px; background-color: #f8fafc; border-left: 3px solid #2563eb;">
                        <h4 style="margin: 0 0 10px 0; color: #1e293b;">${post.postName}</h4>
                        <div style="display: flex; flex-wrap: wrap; gap: 8px;">`;
                
                if (post.candidates && post.candidates.length > 0) {
                    post.candidates.forEach(candidate => {
                        postsHtml += `<span style="padding: 5px 10px; background-color: #e2e8f0; border-radius: 4px; font-size: 14px;">${candidate.name}</span>`;
                    });
                } else {
                    postsHtml += `<span style="color: #64748b;">No candidates listed yet</span>`;
                }
                
                postsHtml += `</div></div>`;
            });
        }

        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: to,
            subject: `You're Registered: ${electionDetails.name}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #ffffff;">
                    <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); border-radius: 10px;">
                        <h1 style="color: #ffffff; margin: 0;">✓ You're Registered!</h1>
                    </div>
                    
                    <div style="padding: 30px 20px;">
                        <p style="font-size: 16px; color: #334155;">Hello <strong>${studentName}</strong>,</p>
                        <p style="font-size: 16px; color: #334155;">You have been successfully registered for:</p>
                        
                        <div style="background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%); padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
                            <h2 style="color: #1e3a8a; margin: 0;">${electionDetails.name}</h2>
                        </div>
                        
                        <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; border-left: 4px solid #2563eb; margin: 20px 0;">
                            <h3 style="margin-top: 0; color: #1e3a8a; font-size: 18px;">📅 Important Dates</h3>
                            <p style="margin: 8px 0; color: #475569;"><strong>Voting Starts:</strong> ${new Date(electionDetails.startTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                            <p style="margin: 8px 0; color: #475569;"><strong>Voting Ends:</strong> ${new Date(electionDetails.endTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                            <p style="margin: 8px 0; color: #475569;"><strong>Results Published:</strong> ${new Date(electionDetails.resultTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                        </div>
                        
                        <div style="background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%); padding: 25px; border-radius: 8px; margin: 25px 0; text-align: center;">
                            <h3 style="color: #166534; margin: 0 0 15px 0; font-size: 18px;">🔑 Your Election Code</h3>
                            <div style="background-color: #ffffff; padding: 20px; border-radius: 6px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                                <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1e3a8a;">
                                    ${referralCode}
                                </div>
                            </div>
                            <p style="margin: 15px 0 0 0; color: #166534; font-size: 14px;">Save this code - you'll need it to vote!</p>
                        </div>
                        
                        ${postsHtml}
                        
                        <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 25px 0;">
                            <h3 style="color: #92400e; margin-top: 0; font-size: 16px;">📝 Voting Instructions & Flow</h3>
                            <ol style="color: #78350f; margin: 10px 0; padding-left: 20px;">
                                <li style="margin-bottom: 8px;"><strong>Login:</strong> Visit the voter portal link and log in with your college email.</li>
                                <li style="margin-bottom: 8px;"><strong>Enter Referral Code:</strong> Enter the unique referral code provided in this email.</li>
                                <li style="margin-bottom: 8px;"><strong>Face Enrollment (Required):</strong> If you are logging in for the first time, you must capture and register your face profile using your camera before you can participate in any election.</li>
                                <li style="margin-bottom: 8px;"><strong>Verify OTP:</strong> Once the election is active, start the voting wizard and verify the OTP sent to your registered email.</li>
                                <li style="margin-bottom: 8px;"><strong>Face Verification:</strong> Verify your identity using your camera before casting your ballot.</li>
                                <li style="margin-bottom: 8px;"><strong>Cast Vote:</strong> Select your preferred candidates and securely submit your ballot.</li>
                            </ol>
                        </div>
                        
                        <div style="text-align: center; margin: 30px 0;">
                            <a href="${process.env.CLIENT_URL || 'https://d3uiapcq065by7.cloudfront.net'}/login/student"
                               style="background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); color: white; padding: 15px 40px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);">
                                Go to Voting Portal →
                            </a>
                        </div>
                        
                        <div style="background-color: #f1f5f9; padding: 15px; border-radius: 6px; margin: 20px 0;">
                            <p style="margin: 0; font-size: 13px; color: #64748b; line-height: 1.6;">
                                <strong>Security Note:</strong> The referral code is for election access only. Your OTP for voting will be sent when you log in. Keep both confidential and do not share them with anyone.
                            </p>
                        </div>
                        
                        <p style="color: #64748b; font-size: 14px; margin-top: 30px;">Thank you for participating!</p>
                    </div>
                    
                    <div style="text-align: center; padding: 20px; border-top: 1px solid #e2e8f0;">
                        <p style="font-size: 12px; color: #94a3b8; margin: 0;">
                            This is an automated message from the Secure Voting System.<br>
                            Please do not reply to this email.
                        </p>
                    </div>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info('Registration email sent: %s', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error('Error sending registration email:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Send OTP email for student login
 * @param {string} to - Recipient email address
 * @param {string} otp - The OTP to send
 * @param {string} studentName - Name of the student
 * @param {string} electionName - Name of the election
 */
const sendOTPEmail = async (to, otp, studentName, electionName) => {
    try {
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: to,
            subject: `Your Voting OTP - ${electionName}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #ffffff;">
                    <div style="text-align: center; padding: 20px; background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); border-radius: 10px;">
                        <h1 style="color: #ffffff; margin: 0;">🔐 Your Voting OTP</h1>
                    </div>
                    
                    <div style="padding: 30px 20px;">
                        <p style="font-size: 16px; color: #334155;">Hello <strong>${studentName}</strong>,</p>
                        <p style="font-size: 16px; color: #334155;">Here's your one-time password to cast your vote in:</p>
                        
                        <div style="background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%); padding: 15px; border-radius: 8px; margin: 15px 0; text-align: center;">
                            <h3 style="color: #1e3a8a; margin: 0;">${electionName}</h3>
                        </div>
                        
                        <div style="background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%); padding: 30px; border-radius: 8px; margin: 25px 0; text-align: center;">
                            <p style="color: #166534; margin: 0 0 15px 0; font-weight: bold; font-size: 14px;">YOUR OTP CODE</p>
                            <div style="background-color: #ffffff; padding: 20px; border-radius: 6px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);">
                                <div style="font-size: 36px; font-weight: bold; letter-spacing: 10px; color: #1e3a8a;">
                                    ${otp}
                                </div>
                            </div>
                        </div>
                        
                        <div style="background-color: #fef3c7; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b; margin: 25px 0;">
                            <p style="margin: 0; color: #92400e; font-size: 14px;">
                                ⏱️ <strong>This OTP expires in 10 minutes.</strong> Use it immediately to cast your vote.
                            </p>
                        </div>
                        
                        <div style="background-color: #fee2e2; padding: 20px; border-radius: 8px; border-left: 4px solid #dc2626; margin: 25px 0;">
                            <p style="margin: 0; color: #991b1b; font-size: 13px; line-height: 1.6;">
                                <strong>⚠️ Security Warning:</strong> Never share this OTP with anyone. Our staff will never ask for your OTP. If you didn't request this code, please ignore this email.
                            </p>
                        </div>
                    </div>
                    
                    <div style="text-align: center; padding: 20px; border-top: 1px solid #e2e8f0;">
                        <p style="font-size: 12px; color: #94a3b8; margin: 0;">
                            Secure Voting System - Automated Message<br>
                            Do not reply to this email
                        </p>
                    </div>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info('OTP email sent: %s', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error('Error sending OTP email:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Send professional election results email to a voter
 * @param {string} to - Recipient email address
 * @param {string} voterName - Name of the voter
 * @param {object} election - Election object
 * @param {object} electionStats - Election statistics (totalVoters, totalVotes, turnoutPercentage)
 */
const sendElectionResultsEmail = async (to, voterName, election, electionStats) => {
    logger.debug("🏆 RESULT EMAIL TRIGGERED");

    try {
        // Calculate accurate results directly from Vote collection as source of truth
        const voteResults = await Vote.aggregate([
            { $match: { electionId: election._id } },
            { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } },
            { $sort: { "_id.post": 1, count: -1 } }
        ]);
        
        // Group vote results by post for easier processing
        const voteResultsByPost = {};
        voteResults.forEach(result => {
            if (!voteResultsByPost[result._id.post]) {
                voteResultsByPost[result._id.post] = [];
            }
            voteResultsByPost[result._id.post].push({
                name: result._id.candidate,
                votes: result.count
            });
        });
        
        // Format results for each post
        let resultsHtml = '';
        
        election.posts.forEach((post) => {
            const postVotes = voteResultsByPost[post.postName] || [];
            
            // Sort candidates by votes (descending)
            const sortedCandidates = [...postVotes].sort((a, b) => b.votes - a.votes);
            const winner = sortedCandidates.length > 0 && sortedCandidates[0].votes > 0 ? sortedCandidates[0] : null;
            const totalPostVotes = sortedCandidates.reduce((sum, candidate) => sum + candidate.votes, 0);
            
            resultsHtml += `
                <div style="background-color: #ffffff; border: 2px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 20px 0;">
                    <h3 style="color: #1e3a8a; margin-top: 0; font-size: 18px; border-bottom: 2px solid #3b82f6; padding-bottom: 10px;">
                        ${post.postName}
                    </h3>
            `;
            
            if (winner) {
                resultsHtml += `
                    <div style="background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%); padding: 15px; border-radius: 6px; margin: 15px 0; border-left: 4px solid #16a34a;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <span style="font-size: 24px;">🏆</span>
                            <div>
                                <p style="margin: 0; color: #166534; font-weight: bold; font-size: 16px;">Winner</p>
                                <p style="margin: 5px 0 0 0; color: #15803d; font-size: 20px; font-weight: bold;">${winner.name}</p>
                                <p style="margin: 5px 0 0 0; color: #16653d; font-size: 14px;">${winner.votes} ${winner.votes === 1 ? 'vote' : 'votes'}</p>
                            </div>
                        </div>
                    </div>
                `;
            } else {
                resultsHtml += `
                    <div style="background-color: #fef3c7; padding: 15px; border-radius: 6px; margin: 15px 0;">
                        <p style="margin: 0; color: #92400e;">No votes cast for this position.</p>
                    </div>
                `;
            }
            
            resultsHtml += `
                    <div style="margin-top: 15px;">
                        <h4 style="color: #475569; font-size: 14px; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">Vote Breakdown</h4>
                        <table style="width: 100%; border-collapse: collapse;">
                            <thead>
                                <tr style="background-color: #f1f5f9;">
                                    <th style="padding: 10px; text-align: left; border-bottom: 2px solid #cbd5e1; color: #334155; font-size: 13px;">Candidate</th>
                                    <th style="padding: 10px; text-align: right; border-bottom: 2px solid #cbd5e1; color: #334155; font-size: 13px;">Votes</th>
                                </tr>
                            </thead>
                            <tbody>
            `;
            
            sortedCandidates.forEach((candidate, index) => {
                const isWinner = winner && candidate.name === winner.name;
                resultsHtml += `
                    <tr style="${isWinner ? 'background-color: #f0fdf4;' : ''}">
                        <td style="padding: 12px; border-bottom: 1px solid #e2e8f0; color: ${isWinner ? '#15803d' : '#475569'}; font-weight: ${isWinner ? 'bold' : 'normal'};">
                            ${candidate.name} ${isWinner ? '🏆' : ''}
                        </td>
                        <td style="padding: 12px; text-align: right; border-bottom: 1px solid #e2e8f0; color: ${isWinner ? '#15803d' : '#475569'}; font-weight: ${isWinner ? 'bold' : 'normal'};">
                            ${candidate.votes}
                        </td>
                    </tr>
                `;
            });
            
            resultsHtml += `
                            </tbody>
                        </table>
                        ${totalPostVotes > 0 ? `<p style="margin: 10px 0 0 0; color: #64748b; font-size: 12px; text-align: right;">Total votes: ${totalPostVotes}</p>` : ''}
                    </div>
                </div>
            `;
        });

        // Format dates for display in IST
        const formatDate = (date) => {
            return new Date(date).toLocaleString('en-IN', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Kolkata'
            });
        };

        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: to,
            subject: `Official Election Results: ${election.name}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 700px; margin: 0 auto; padding: 20px; background-color: #f8fafc;">
                    <!-- Header -->
                    <div style="text-align: center; padding: 30px 20px; background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); border-radius: 10px 10px 0 0;">
                        <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: bold;">Official Election Results</h1>
                        <p style="color: #e0e7ff; margin: 10px 0 0 0; font-size: 16px;">Secure Campus Voting System</p>
                    </div>
                    
                    <!-- Main Content -->
                    <div style="background-color: #ffffff; padding: 30px 20px; border-radius: 0 0 10px 10px;">
                        <!-- Election Title -->
                        <div style="text-align: center; margin-bottom: 30px;">
                            <h2 style="color: #1e3a8a; margin: 0; font-size: 24px; font-weight: bold;">${election.name}</h2>
                            <p style="color: #64748b; margin: 10px 0 0 0; font-size: 14px;">Election Code: ${election.referralCode}</p>
                        </div>
                        
                        <!-- Election Summary -->
                        <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; border-left: 4px solid #2563eb; margin: 20px 0;">
                            <h3 style="margin-top: 0; color: #1e3a8a; font-size: 18px; margin-bottom: 15px;">📊 Election Summary</h3>
                            <table style="width: 100%; border-collapse: collapse;">
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold; width: 50%;">Election Name:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px;">${election.name}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">Election Code:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px;">${election.referralCode}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">Start Time:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px;">${formatDate(election.startTime)}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">End Time:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px;">${formatDate(election.endTime)}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">Result Publication Time:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px;">${formatDate(election.resultTime)}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">Total Eligible Voters:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px; font-weight: bold;">${electionStats.totalVoters}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">Total Votes Cast:</td>
                                    <td style="padding: 8px 0; color: #1e293b; font-size: 14px; font-weight: bold;">${electionStats.totalVotes}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0; color: #475569; font-size: 14px; font-weight: bold;">Turnout Percentage:</td>
                                    <td style="padding: 8px 0; color: #15803d; font-size: 14px; font-weight: bold;">${electionStats.turnoutPercentage}%</td>
                                </tr>
                            </table>
                        </div>
                        
                        <!-- Results Section -->
                        <div style="margin: 30px 0;">
                            <h3 style="color: #1e3a8a; font-size: 20px; margin-bottom: 20px; text-align: center; border-bottom: 3px solid #3b82f6; padding-bottom: 10px;">📋 Results by Position</h3>
                            ${resultsHtml}
                        </div>
                        
                        <!-- Thank You Message -->
                        <div style="background-color: #f0fdf4; padding: 20px; border-radius: 8px; border-left: 4px solid #16a34a; margin: 25px 0; text-align: center;">
                            <h3 style="color: #166534; margin: 0 0 10px 0; font-size: 18px;">Thank You For Participating!</h3>
                            <p style="margin: 0; color: #15803d; font-size: 15px; line-height: 1.5;">
                                Thank you for participating in our campus democratic process. Your vote plays a vital role in shaping our leadership.
                            </p>
                        </div>
                        
                        <!-- CTA Button -->
                        <div style="text-align: center; margin: 40px 0 30px 0;">
                            <a href="${process.env.CLIENT_URL || 'https://d3uiapcq065by7.cloudfront.net'}/election/${election._id}/results"
                               style="background: linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%); color: white; padding: 15px 40px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3);">
                                View Full Results Online →
                            </a>
                        </div>
                        
                        <!-- Footer Disclaimer -->
                        <div style="background-color: #f1f5f9; padding: 15px; border-radius: 6px; margin: 30px 0 0 0; border-top: 2px solid #e2e8f0;">
                            <p style="margin: 0; font-size: 12px; color: #64748b; text-align: center; line-height: 1.6;">
                                <strong>Disclaimer:</strong> This is a system-generated official result. All votes have been cryptographically verified and the results are final.
                            </p>
                        </div>
                    </div>
                    
                    <!-- Email Footer -->
                    <div style="text-align: center; padding: 20px; margin-top: 20px;">
                        <p style="font-size: 12px; color: #94a3b8; margin: 0;">
                            This is an automated message from the Secure Voting System.<br>
                            Please do not reply to this email.
                        </p>
                    </div>
                </div>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info('Election results email sent: %s', info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error('Error sending election results email:', error);
        return { success: false, error: error.message };
    }
};

module.exports = { sendOTPEmail, sendRegistrationEmail, sendElectionResultsEmail };