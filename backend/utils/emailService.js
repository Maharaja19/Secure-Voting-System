const Election = require("../models/Election");
const Voter = require("../models/Voter");
const Vote = require("../models/Vote");
const nodemailer = require("nodemailer");
const logger = require("./logger");
const fs = require("fs");
const path = require("path");

// Environment-driven email sender details
const FROM_NAME = process.env.EMAIL_FROM_NAME || "Secure Voting Platform";
const FROM_ADDRESS = process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_USER || "securecampusvoting@gmail.com";
const SENDER_STRING = `"${FROM_NAME}" <${FROM_ADDRESS}>`;

// Create transporter using environment variables
const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: parseInt(process.env.EMAIL_PORT || "587"),
    secure: false, // true for 465, false for other ports
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Helper to read and compile template placeholders
const loadTemplate = (templateName, data = {}) => {
    const templatePath = path.join(__dirname, "../templates", templateName);
    let html = fs.readFileSync(templatePath, "utf8");
    for (const key in data) {
        const regex = new RegExp(`{{${key}}}`, "g");
        html = html.replace(regex, data[key] !== undefined && data[key] !== null ? data[key] : "");
    }
    return html;
};

// Safe organization name getter helper
const getOrgName = (electionDetails) => {
    if (!electionDetails) return "Secure Voting Platform";
    if (typeof electionDetails.organization === "string" && electionDetails.organization.trim()) {
        return electionDetails.organization.trim();
    }
    if (electionDetails.organization && typeof electionDetails.organization === "object" && electionDetails.organization.name) {
        return electionDetails.organization.name.trim() || "Secure Voting Platform";
    }
    if (electionDetails.organizationName && typeof electionDetails.organizationName === "string") {
        return electionDetails.organizationName.trim() || "Secure Voting Platform";
    }
    return "Secure Voting Platform";
};

/**
 * Send election registration email with referral code
 */
const sendRegistrationEmail = async (to, referralCode, voterName, electionDetails) => {
    logger.debug("📧 Registration Email Triggered");

    try {
        const orgName = getOrgName(electionDetails);

        // Format election posts and candidates for email
        let postsHtml = "";
        if (electionDetails.posts && electionDetails.posts.length > 0) {
            postsHtml = '<div style="margin-bottom: 25px;"><h3 style="color: #1e3a8a; margin-top: 0; font-size: 16px;">Election Posts & Candidates:</h3>';
            electionDetails.posts.forEach((post) => {
                postsHtml += `
                    <div style="margin-bottom: 15px; padding: 12px; background-color: #f8fafc; border-left: 3px solid #2563eb; border-radius: 4px;">
                        <h4 style="margin: 0 0 8px 0; color: #1e293b; font-size: 14px;">${post.postName}</h4>
                        <div style="display: flex; flex-wrap: wrap; gap: 8px;">`;

                if (post.candidates && post.candidates.length > 0) {
                    post.candidates.forEach((candidate) => {
                        const candName = typeof candidate === "string" ? candidate : candidate.name;
                        postsHtml += `<span style="padding: 4px 10px; background-color: #e2e8f0; border-radius: 4px; font-size: 13px; color: #334155;">${candName}</span>`;
                    });
                } else {
                    postsHtml += `<span style="color: #64748b; font-size: 13px;">No candidates listed yet</span>`;
                }

                postsHtml += `</div></div>`;
            });
            postsHtml += "</div>";
        }

        const portalUrl = (process.env.CLIENT_URL || "https://d3uiapcq065by7.cloudfront.net") + "/login/voter";

        const formatDateStr = (date) => {
            if (!date) return "N/A";
            return new Date(date).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            });
        };

        const html = loadTemplate("registrationEmail.html", {
            organizationName: orgName,
            voterName: voterName || "Voter",
            electionName: electionDetails.name || "Election",
            referralCode: referralCode,
            startTime: formatDateStr(electionDetails.startTime),
            endTime: formatDateStr(electionDetails.endTime),
            resultTime: formatDateStr(electionDetails.resultTime),
            portalUrl: portalUrl,
            postsHtml: postsHtml
        });

        const mailOptions = {
            from: SENDER_STRING,
            to: to,
            subject: `Registration Confirmed: ${electionDetails.name || "Secure Voting Platform"}`,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("Registration email sent: %s", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error("Error sending registration email:", error);
        return { success: false, error: error.message };
    }
};

/**
 * Send OTP email for voter login
 */
const sendOTPEmail = async (to, otp, voterName, electionName, organizationName) => {
    try {
        const orgName = organizationName || "Secure Voting Platform";

        const html = loadTemplate("otpEmail.html", {
            organizationName: orgName,
            voterName: voterName || "Voter",
            electionName: electionName || "Election",
            otp: otp
        });

        const mailOptions = {
            from: SENDER_STRING,
            to: to,
            subject: `Your Voting OTP - ${electionName}`,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("OTP email sent: %s", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error("Error sending OTP email:", error);
        return { success: false, error: error.message };
    }
};

/**
 * Send professional election results email to a voter
 */
const sendElectionResultsEmail = async (to, voterName, election, electionStats) => {
    logger.debug("🏆 RESULT EMAIL TRIGGERED");

    try {
        const orgName = getOrgName(election);

        // Aggregate vote results from Vote model
        const voteResults = await Vote.aggregate([
            { $match: { electionId: election._id } },
            { $group: { _id: { post: "$post", candidate: "$candidate" }, count: { $sum: 1 } } },
            { $sort: { "_id.post": 1, count: -1 } }
        ]);

        const voteResultsByPost = {};
        voteResults.forEach((result) => {
            if (!voteResultsByPost[result._id.post]) {
                voteResultsByPost[result._id.post] = [];
            }
            voteResultsByPost[result._id.post].push({
                name: result._id.candidate,
                votes: result.count
            });
        });

        let resultsHtml = "";
        election.posts.forEach((post) => {
            const postVotes = voteResultsByPost[post.postName] || [];
            const sortedCandidates = [...postVotes].sort((a, b) => b.votes - a.votes);
            const winner = sortedCandidates.length > 0 && sortedCandidates[0].votes > 0 ? sortedCandidates[0] : null;

            resultsHtml += `
                <div style="background-color: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 18px; margin-bottom: 20px;">
                    <h4 style="color: #1e3a8a; margin: 0 0 12px 0; font-size: 16px; border-bottom: 2px solid #3b82f6; padding-bottom: 6px;">
                        ${post.postName}
                    </h4>
            `;

            if (winner) {
                resultsHtml += `
                    <div style="background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); padding: 12px; border-radius: 6px; margin-bottom: 12px; border-left: 4px solid #16a34a;">
                        <span style="font-size: 14px; font-weight: 700; color: #166534;">WINNER 🏆</span>
                        <div style="font-size: 18px; font-weight: 800; color: #15803d; margin-top: 2px;">${winner.name}</div>
                        <div style="font-size: 13px; color: #16653d;">${winner.votes} ${winner.votes === 1 ? "vote" : "votes"}</div>
                    </div>
                `;
            } else {
                resultsHtml += `
                    <div style="background-color: #fef3c7; padding: 10px; border-radius: 6px; margin-bottom: 12px; font-size: 13px; color: #92400e;">
                        No votes recorded for this position.
                    </div>
                `;
            }

            resultsHtml += `
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                    <thead>
                        <tr style="background-color: #f1f5f9; color: #475569;">
                            <th style="padding: 8px; text-align: left;">Candidate</th>
                            <th style="padding: 8px; text-align: right;">Votes</th>
                        </tr>
                    </thead>
                    <tbody>
            `;

            sortedCandidates.forEach((candidate) => {
                const isWinner = winner && candidate.name === winner.name;
                resultsHtml += `
                    <tr style="${isWinner ? "background-color: #f0fdf4; font-weight: bold; color: #15803d;" : "color: #334155;"}">
                        <td style="padding: 8px; border-bottom: 1px solid #f1f5f9;">${candidate.name} ${isWinner ? "🏆" : ""}</td>
                        <td style="padding: 8px; text-align: right; border-bottom: 1px solid #f1f5f9;">${candidate.votes}</td>
                    </tr>
                `;
            });

            resultsHtml += `
                    </tbody>
                </table>
            </div>`;
        });

        const resultsUrl = (process.env.CLIENT_URL || "https://d3uiapcq065by7.cloudfront.net") + `/election/${election._id}/results`;

        const html = loadTemplate("resultEmail.html", {
            organizationName: orgName,
            electionName: election.name,
            referralCode: election.referralCode,
            totalVoters: electionStats.totalVoters,
            totalVotes: electionStats.totalVotes,
            turnoutPercentage: electionStats.turnoutPercentage,
            resultsHtml: resultsHtml,
            resultsUrl: resultsUrl
        });

        const mailOptions = {
            from: SENDER_STRING,
            to: to,
            subject: `Official Election Results: ${election.name}`,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("Election results email sent: %s", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error("Error sending election results email:", error);
        return { success: false, error: error.message };
    }
};

/**
 * Send Face Registration Successful email
 */
const sendFaceRegistrationEmail = async (to, voterName, electionDetails) => {
    try {
        const orgName = getOrgName(electionDetails);
        const portalUrl = (process.env.CLIENT_URL || "https://d3uiapcq065by7.cloudfront.net") + "/login/voter";

        const html = loadTemplate("faceRegistrationEmail.html", {
            organizationName: orgName,
            voterName: voterName || "Voter",
            portalUrl: portalUrl
        });

        const mailOptions = {
            from: SENDER_STRING,
            to: to,
            subject: `Face Registration Successful - Secure Voting Platform`,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("Face registration email sent: %s", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error("Error sending face registration email:", error);
        return { success: false, error: error.message };
    }
};

/**
 * Send Election Reminder email (e.g. 24 hours or 1 hour before)
 */
const sendReminderEmail = async (to, voterName, electionDetails, reminderTimingText = "starts soon") => {
    try {
        const orgName = getOrgName(electionDetails);
        const portalUrl = (process.env.CLIENT_URL || "https://d3uiapcq065by7.cloudfront.net") + "/login/voter";

        const formatDateStr = (date) => {
            if (!date) return "N/A";
            return new Date(date).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            });
        };

        const html = loadTemplate("reminderEmail.html", {
            organizationName: orgName,
            voterName: voterName || "Voter",
            electionName: electionDetails.name,
            reminderTimingText: reminderTimingText,
            startTime: formatDateStr(electionDetails.startTime),
            endTime: formatDateStr(electionDetails.endTime),
            portalUrl: portalUrl
        });

        const mailOptions = {
            from: SENDER_STRING,
            to: to,
            subject: `Election Reminder: ${electionDetails.name}`,
            html: html
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info("Reminder email sent: %s", info.messageId);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        logger.error("Error sending reminder email:", error);
        return { success: false, error: error.message };
    }
};

module.exports = {
    sendOTPEmail,
    sendRegistrationEmail,
    sendElectionResultsEmail,
    sendFaceRegistrationEmail,
    sendReminderEmail
};