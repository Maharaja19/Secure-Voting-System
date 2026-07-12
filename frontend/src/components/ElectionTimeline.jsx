import React from 'react';
import { formatISTDateTime } from '../utils/timeUtilsFrontend';
import { Check, Clock, Play, Lock, Award } from 'lucide-react';

const ElectionTimeline = ({ role = 'voter', currentStatus, startTime, endTime, resultTime }) => {
    // Normalize status names for backward compatibility
    const status = (currentStatus || 'UPCOMING').toUpperCase();
    
    let normalizedStatus = status;
    if (status === 'LIVE') normalizedStatus = 'ACTIVE';
    if (status === 'ENDED') normalizedStatus = 'COMPLETED';

    // Steps configuration
    const commissionerSteps = [
        { key: 'CREATED', label: 'Created', icon: Check, description: 'Election configured' },
        { key: 'UPCOMING', label: 'Upcoming', icon: Clock, description: `Starts: ${formatISTDateTime(startTime)}` },
        { key: 'ACTIVE', label: 'Active', icon: Play, description: `Voting closes: ${formatISTDateTime(endTime)}` },
        { key: 'COMPLETED', label: 'Completed', icon: Lock, description: `Results: ${formatISTDateTime(resultTime)}` },
        { key: 'RESULT_PUBLISHED', label: 'Results Published', icon: Award, description: 'Final tallies released' }
    ];

    const voterSteps = [
        { key: 'UPCOMING', label: 'Upcoming', icon: Clock, description: `Starts: ${formatISTDateTime(startTime)}` },
        { key: 'ACTIVE', label: 'Active', icon: Play, description: `Voting closes: ${formatISTDateTime(endTime)}` },
        { key: 'COMPLETED', label: 'Completed', icon: Lock, description: `Results release: ${formatISTDateTime(resultTime)}` },
        { key: 'RESULT_PUBLISHED', label: 'Results Published', icon: Award, description: 'Final results out' }
    ];

    const steps = role === 'commissioner' ? commissionerSteps : voterSteps;

    // Determine current step index
    let currentStepIndex = 0;
    if (normalizedStatus === 'UPCOMING') currentStepIndex = role === 'commissioner' ? 1 : 0;
    else if (normalizedStatus === 'ACTIVE') currentStepIndex = role === 'commissioner' ? 2 : 1;
    else if (normalizedStatus === 'COMPLETED') currentStepIndex = role === 'commissioner' ? 3 : 2;
    else if (normalizedStatus === 'RESULT_PUBLISHED') currentStepIndex = role === 'commissioner' ? 4 : 3;

    return (
        <div style={containerStyle}>
            <div style={timelineWrapperStyle}>
                {steps.map((step, index) => {
                    const isCompleted = index < currentStepIndex || (role === 'commissioner' && index === 0);
                    const isActive = index === currentStepIndex;
                    const isFuture = index > currentStepIndex;

                    const IconComponent = step.icon;

                    let stepColor = 'var(--text-muted, #94a3b8)';
                    let circleBg = 'var(--card-bg, #1e293b)';
                    let borderColor = 'var(--border, #334155)';

                    if (isCompleted) {
                        stepColor = '#22c55e'; // Green
                        circleBg = 'rgba(34, 197, 94, 0.1)';
                        borderColor = '#22c55e';
                    } else if (isActive) {
                        stepColor = 'var(--primary, #6366f1)'; // Active Color (Indigo/Blue)
                        circleBg = 'rgba(99, 102, 241, 0.15)';
                        borderColor = 'var(--primary, #6366f1)';
                    }

                    return (
                        <React.Fragment key={step.key}>
                            {/* Step Item */}
                            <div style={stepItemStyle}>
                                <div 
                                    style={{
                                        ...circleStyle,
                                        backgroundColor: circleBg,
                                        borderColor: borderColor,
                                        boxShadow: isActive ? '0 0 15px rgba(99, 102, 241, 0.4)' : 'none'
                                    }}
                                >
                                    <IconComponent 
                                        size={18} 
                                        color={isCompleted ? '#22c55e' : (isActive ? 'var(--primary, #6366f1)' : '#64748b')} 
                                    />
                                </div>
                                <div style={textContainerStyle}>
                                    <span style={{ ...labelStyle, color: isActive ? 'var(--text-main, #f8fafc)' : 'var(--text-secondary, #cbd5e1)', fontWeight: isActive ? '800' : '600' }}>
                                        {step.label}
                                    </span>
                                    <span style={descStyle}>
                                        {step.description}
                                    </span>
                                </div>
                            </div>

                            {/* Connecting Line */}
                            {index < steps.length - 1 && (
                                <div 
                                    style={{
                                        ...lineStyle,
                                        backgroundColor: isCompleted ? '#22c55e' : 'var(--border, #334155)',
                                        background: isCompleted 
                                            ? '#22c55e' 
                                            : (isActive ? 'linear-gradient(90deg, var(--primary, #6366f1) 0%, var(--border, #334155) 100%)' : 'var(--border, #334155)')
                                    }}
                                />
                            )}
                        </React.Fragment>
                    );
                })}
            </div>
        </div>
    );
};

// Elegant Premium Styling
const containerStyle = {
    width: '100%',
    padding: '1.5rem',
    background: 'rgba(30, 41, 59, 0.4)', // Glassmorphic translucent backdrop
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    borderRadius: '16px',
    border: '1px solid var(--border, rgba(255, 255, 255, 0.05))',
    margin: '1.5rem 0',
    overflowX: 'auto'
};

const timelineWrapperStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    minWidth: '600px', // Prevent squishing
    padding: '0.5rem 1rem'
};

const stepItemStyle = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    position: 'relative',
    flex: '1 1 0px',
    zIndex: 2
};

const circleStyle = {
    width: '42px',
    height: '42px',
    borderRadius: '50%',
    border: '2px solid',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    cursor: 'default'
};

const textContainerStyle = {
    marginTop: '0.75rem',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    maxWidth: '150px'
};

const labelStyle = {
    fontSize: '0.875rem',
    letterSpacing: '-0.01em',
    marginBottom: '0.25rem'
};

const descStyle = {
    fontSize: '0.7rem',
    color: 'var(--text-muted, #94a3b8)',
    fontWeight: '500',
    lineHeight: '1.3'
};

const lineStyle = {
    height: '2px',
    flex: '1 1 0px',
    margin: '0 -20px',
    transform: 'translateY(-22px)', // Align line horizontally with circles
    zIndex: 1,
    transition: 'all 0.5s ease'
};

export default ElectionTimeline;
